# SceneNote · Movie features

Movie form, entry actions, search/filter, local catalog and recommendations.
This file records the data contract, the decisions behind each feature and the acceptance checks.

## 1. Diary entry contract

Entries are stored in the Supabase `movie_entries` table.

| Field | Type | Set by | Rule |
|---|---|---|---|
| `id` | uuid | database | Primary key |
| `user_id` | uuid | session | Taken from the signed-in user, never from the form |
| `title` | text | form | Required, trimmed, not empty |
| `release_year` | integer | form | Required, 1888 to next year |
| `genre` | text | form | Required, exactly one value from `GENRES` in `js/catalog.js` |
| `watched_on` | date (`YYYY-MM-DD`) | form | Required |
| `rating` | integer | form | Required, whole number 1–10 |
| `note` | text | form | Optional short note |
| `created_at` | timestamp | database | Set on insert |

### Data access functions (agreed interface)

All functions are async. Write functions resolve only after the database confirms success and reject with an error otherwise.

| Function | Returns |
|---|---|
| `listEntries()` | Array of the signed-in user's entries |
| `getEntry(id)` | The entry, or `null` when it does not exist |
| `createEntry(fields)` | The saved entry |
| `updateEntry(id, fields)` | The updated entry |
| `deleteEntry(id)` | Nothing; rejects if the delete failed |

`fields` contains only `title`, `release_year`, `genre`, `watched_on`, `rating` and `note`.

### Sample entries

Form input → saved entry → movie card:

```js
// Form input
{ title: "  Arrival ", release_year: "2016", genre: "Sci-Fi",
  watched_on: "2026-10-14", rating: "9", note: "Thoughtful sci-fi, memorable ending." }

// Fields sent to createEntry
{ title: "Arrival", release_year: 2016, genre: "Sci-Fi",
  watched_on: "2026-10-14", rating: 9, note: "Thoughtful sci-fi, memorable ending." }
```

| Title | Year | Genre | Watched | Rating | Note | Card |
|---|---|---|---|---|---|---|
| Arrival | 2016 | Sci-Fi | 2026-10-14 | 9 | Thoughtful sci-fi, memorable ending. | `Arrival · 2016 • Sci-Fi • 14 Oct · 9/10` |
| Whiplash | 2014 | Drama | 2026-09-20 | 8 | Intense and inspiring. | `Whiplash · 2014 • Drama • 20 Sep · 8/10` |

## 2. Movie form validation (`js/form.js`)

### Markup

The form is `#movie-form` in `movie.html`; its selectors are owned by Çağrı and listed in `docs/ui.md`.
Input names match the `movie_entries` columns: `title`, `release_year`, `genre`, `watched_on`, `rating`, `note`.
Each field's error text goes into `#<field>-error` (for example `#title-error`).
The genre options are static in the HTML and use the same spelling as `GENRES` (checked by `tests/catalog.test.js`).

Invalid inputs get Bootstrap's `is-invalid` class and `aria-invalid="true"`, and the first invalid input receives focus.

### Rules

| Field | Rule | Message |
|---|---|---|
| `title` | Trimmed, required, at most 200 characters | Enter the movie title. |
| `release_year` | 4-digit whole number from 1888 to next year | Enter a year between 1888 and 2027. |
| `genre` | One value from `GENRES` | Choose a genre from the list. |
| `watched_on` | Real `YYYY-MM-DD` date, not in the future, not before the release year | Enter a valid date. / The watch date cannot be in the future. |
| `rating` | Whole number 1–10 | Rating must be a whole number from 1 to 10. |
| `note` | Optional, trimmed, at most 280 characters | Note must be 280 characters or fewer. |

All errors are reported together. `validateMovieFields(raw)` returns `{ ok: true, fields }` with `release_year` and `rating` as numbers, or `{ ok: false, errors }`.

`attachMovieForm(form, onValid)` calls `onValid(fields)` only when the form is valid, so an invalid form never reaches `createEntry` or `updateEntry`.

### Acceptance check (day 03)

Run `node --test` from the project root.

| Input | Expected | Result |
|---|---|---|
| Blank title | "Enter the movie title." | Pass |
| Missing watch date | "Enter the date you watched the movie." | Pass |
| Rating 0, 11, 8.5 | "Rating must be a whole number from 1 to 10." | Pass |
| Rating 1 and 10 | Accepted | Pass |
| Valid Arrival draft | `{ title: "Arrival", release_year: 2016, genre: "Sci-Fi", watched_on: "2026-10-14", rating: 9, note: "…" }` | Pass |

## 3. Local catalog (`js/catalog.js`)

| Export | Purpose |
|---|---|
| `CATALOG` | Fixed list of 36 movies (`title`, `release_year`, `genre`), 4 per genre |
| `GENRES` | Genres in first-appearance order: Sci-Fi, Drama, Comedy, Thriller, Animation, Horror, Romance, Action, Documentary |
| `DEFAULT_PICKS` | Ordered fallback list used when there is no high rating |
| `isValidGenre(genre)` | `true` only for a value in `GENRES` |
| `movieKey(title, year)` | Identity used to check whether a movie is already in the diary |
| `getCatalogByGenre(genre)` | Catalog movies of one genre, in catalog order |

The Sci-Fi group is Arrival, Moon, Contact and Gattaca, so after Arrival is logged the other three are still available.

### Decisions

- **One genre spelling.** The genre options in `movie.html` and `diary.html` use the same strings as `GENRES` (`Sci-Fi`, not `Science fiction`). `tests/catalog.test.js` fails if the two lists drift apart.
- **Already watched.** A catalog movie counts as watched when a diary entry has the same trimmed, lower-case title and the same release year: `movieKey("  arrival ", 2016) === movieKey("Arrival", 2016)`.
- **Tie between genres.** If two genres have the same number of entries rated 8–10, the genre that appears first in the catalog wins.
- **Default picks.** With no entry rated 8 or higher, the first three unwatched movies from `DEFAULT_PICKS` are shown: The Shawshank Redemption, Spirited Away, The Grand Budapest Hotel, Mad Max: Fury Road, Get Out.
- **Order.** Recommendations follow catalog order.
- **Fewer candidates.** If fewer than three movies are available, show the ones that are left. If none are left, show an empty-state message.

### Acceptance check (day 02)

| Check | Expected |
|---|---|
| Arrival (2016) is in the diary, Sci-Fi movies not watched | Moon, Contact, Gattaca |
| Catalog genres equal the 9 genre options in the UI | Yes |
| No duplicate `movieKey` in the catalog | Yes |
| Every default pick exists in the catalog | Yes |

## 4. Recommendations (`js/recommendations.js`)

### Rule

1. Take diary entries rated 8–10.
2. Count them per genre. The genre with the most entries wins; on a tie, the genre that appears first in the catalog wins.
3. Suggest up to 3 catalog movies of that genre that are not in the diary, in catalog order.
4. With no entry rated 8 or higher, suggest the first 3 unwatched `DEFAULT_PICKS`.
5. If no candidate is left, show the empty state (`#rec-empty`).

### Functions

| Function | Returns |
|---|---|
| `getRecommendations(entries)` | `{ genre, movies }`; `genre` is `null` when default picks are used, `movies` has 0–3 catalog movies |
| `topRatedGenre(entries)` | Winning genre or `null` |
| `describeRecommendations(result)` | `{ heading, reason }` for `#rec-heading` and `#rec-reason` |
| `initRecommendationsPage(document, loadEntries)` | Shows loading, then the list, the empty state or the error state |

On `recommendations.html` the module loads the diary with `listEntries()` from `js/data.js` (see section 6).

### Page text

| Case | `#rec-heading` | `#rec-reason` |
|---|---|---|
| A genre has ratings of 8+ | Picked for you | Because you rated Sci-Fi highly. |
| No rating of 8+ | Start with these | You haven’t rated a movie 8 or higher yet. |

### Acceptance check (day 07)

`node --test` runs 13 recommendation tests. The page rendering was also checked by loading `recommendations.html` with jsdom.

| Diary | Expected | Result |
|---|---|---|
| Arrival 9 only | Sci-Fi: Moon, Contact, Gattaca | Pass |
| Empty | Defaults: The Shawshank Redemption, Spirited Away, The Grand Budapest Hotel | Pass |
| Arrival 7 | Defaults (7 does not count) | Pass |
| Arrival 8 | Sci-Fi | Pass |
| Whiplash 8 + Arrival 9 (tie) | Sci-Fi (first in catalog) | Pass |
| Spirited Away 6 (a default pick) | Shawshank, Grand Budapest, Mad Max (Spirited Away skipped) | Pass |
| Arrival, Moon, Contact logged, Arrival 9 | Gattaca only | Pass |
| All four Sci-Fi logged, Arrival 9 | Empty state | Pass |
| `"  aRRival "` (2016) logged | Treated as Arrival | Pass |
| Diary fails to load | Error state | Pass |

## 5. Search and genre filter (`js/search.js`)

### Rule

- Title search is partial and ignores case and spaces around the query: `ARR` finds Arrival.
- Genre filter is an exact match; `""` (All genres) shows every genre.
- Both conditions apply together. Notes are not searched, but every found entry keeps its note.
- Filtering returns a new array and never changes the diary list.

### Functions

| Function | Purpose |
|---|---|
| `filterEntries(entries, { query, genre })` | Entries matching both conditions |
| `isFiltering(criteria)` | `true` when a query or genre is set |
| `noResultsText(criteria)` | Text for `#no-results-text`, e.g. No Drama films in your diary match “ARR”. |
| `attachDiaryFilters(document, onChange)` | Calls `onChange({ query, genre })` on typing, genre change, Enter and both "Clear filters" buttons; returns a function that removes the listeners |
| `readFilters(document)`, `clearFilters(document)` | Read or reset `#search-input` and `#genre-filter` |

### Connection to `js/diary.js` (Çağrı)

`diary.js` keeps the full list from `listEntries()` and redraws the cards on every change:

```js
import { attachDiaryFilters, filterEntries, noResultsText } from "./search.js";

attachDiaryFilters(document, (criteria) => {
  const visible = filterEntries(allEntries, criteria);
  renderCards(visible);
  if (allEntries.length > 0 && visible.length === 0) {
    document.querySelector("#no-results-text").textContent = noResultsText(criteria);
    // show #diary-no-results
  }
});
```

`#diary-empty` is for an empty diary; `#diary-no-results` is for a search with no matches.

### Acceptance check (day 06)

`node --test` runs 10 search tests. The listeners were also checked on `diary.html` with jsdom.

| Diary: Arrival (Sci-Fi), Whiplash (Drama) | Expected | Result |
|---|---|---|
| Empty query, All genres | Arrival, Whiplash | Pass |
| `ARR`, All genres | Arrival | Pass |
| `ARR` + Sci-Fi | Arrival | Pass |
| `ARR` + Drama | No results | Pass |
| Clear filters (toolbar and no-results button) | Fields reset, Arrival, Whiplash | Pass |
| Diary list after filtering | Unchanged | Pass |
| Found Arrival | Note is still "Thoughtful sci-fi, memorable ending." | Pass |

## 6. Data layer and saving a movie

### `js/data.js`

`form.js`, `recommendations.js` and `diary-actions.js` import the data functions from `js/data.js` only.
Each function forwards to the function with the same name in `js/entries.js` (Supabase), so these pages use the same data as `diary.js`.

| Function | Status (14 December) |
|---|---|
| `listEntries`, `getEntry`, `createEntry` | Supabase |
| `updateEntry`, `deleteEntry` | Supabase (Cihad, PR #15). No change was needed in `data.js`. |

`NotAvailableError` is only thrown if `entries.js` stops exporting one of the five functions.

If no row changes (someone else's entry, or an entry deleted in another tab), `updateEntry` and `deleteEntry` reject with `code: "not_found"` (`docs/data.md`). The pages never show this as a success: saving an edit shows "Movie not saved…", and confirming a delete shows "Movie not deleted…" and keeps the card.

`js/entries-mock.js` keeps the same contract in `localStorage` and is used by the tests. To try a failure there, set `localStorage.setItem("sn:mock-fail", "create")` (also `update`, `delete`, `list`, `get`).

### Saving (`movie.html`, add mode)

1. Submit → validate. Invalid: show the errors, no save call.
2. Valid: hide `#form-message`, disable `#movie-fields`, call `createEntry(fields)`. Further submits are ignored until it finishes.
3. Success: write `{ text: "Movie saved.", tone: "success" }` to `sessionStorage["sn:flash"]` and go to `diary.html`.
4. Failure: enable the fields again, keep everything the user typed, show "Movie not saved. Check your connection and try again." in `#form-message` with `data-tone="error"`.

### Acceptance check (day 04)

Checked by loading `movie.html` with jsdom and the mock (`node --test` also runs 6 mock tests).

| Case | Expected | Result |
|---|---|---|
| Blank title, rating 8.5 | Both errors shown, focus on title, no save call | Pass |
| Valid Arrival, submit pressed 3 times | 1 save call, 1 stored entry, fields locked while saving | Pass |
| Saved entry | Arrival, 2016, Sci-Fi, 2026-10-14, 9 (number), note kept | Pass |
| After success | Flash "Movie saved." set, navigates to `diary.html` | Pass |
| Save fails | No entry, no flash, no navigation, error message shown, fields unlocked, typed text kept | Pass |

Not yet run in a real browser.

## 7. Edit and confirmed delete

### Edit (`movie.html?id=<id>`, `js/form.js`)

1. `#form-title` and the page title change to "Edit movie"; fields stay locked while `getEntry(id)` runs.
2. Found: the form is filled with the entry and unlocked. Save calls `updateEntry(id, fields)`, so no new row is added, then goes back to `diary.html` with "Movie saved.".
3. Not found (`null`): "This movie isn’t in your diary. It may have been deleted." Fields stay locked.
4. Load fails: "This movie didn’t load. Check your connection and reload the page."
5. Save fails: same as add mode; typed text is kept.

### Delete (`diary.html`, `js/diary-actions.js`)

1. One click listener on `#diary-list` reads the id from `closest('.ticket').dataset.entryId` and puts the film title into `#delete-modal-title`.
2. "Keep movie", the close button or Esc: nothing is deleted.
3. "Delete movie" (`#delete-confirm`): the button is disabled while `deleteEntry(id)` runs, so a double click deletes once.
4. Success: the modal closes, the card's `<li>` is removed and `#diary-message` says "Movie deleted.". `diary.js` (Çağrı) sees the removed `<li>`, drops the entry from its list and updates `#diary-count` and the state: empty diary → "No films yet", filter left without cards → "No matches".
5. Failure: the modal closes, the card stays, `#diary-message` says "Movie not deleted. Check your connection and try again.".

### Acceptance check (day 05)

Checked with jsdom on `movie.html`, and on `diary.html` with Çağrı's `diary.js` drawing the cards, using the mock.

| Case | Expected | Result |
|---|---|---|
| Open Arrival for editing | "Edit movie", all six fields filled, unlocked | Pass |
| Change rating to 10 and the note, save | Still 1 row, same id, new rating and note, back to diary with flash | Pass |
| Unknown id | Not-found message, fields locked | Pass |
| `getEntry` fails | Load error message | Pass |
| `updateEntry` fails | Error message, typed note kept, stored note unchanged, no navigation | Pass |
| Delete → Keep movie | Nothing deleted, card stays | Pass |
| Delete fails | Card stays, error message | Pass |
| Delete → Delete movie (clicked twice) | One delete, card removed, "1 film logged", "Movie deleted." | Pass |
| Delete the last card | "0 films logged", `#diary-empty` shown | Pass |

`updateEntry` and `deleteEntry` are now in `js/entries.js` (see section 6), so both flows reach Supabase. Saving an edit and deleting with a signed-in account have not been run in a real browser yet; they are on the day 08 list.

## 8. Combined acceptance check (day 08)

Covers FR-02 to FR-05 and FR-07 on the merged `development` build, in a real browser with a signed-in account. Fill in "Observed" while running it; leave a failing step as "Fail: …" and pass it to the owner.

Setup:

- `python3 -m http.server 5500` in the project root, open `http://localhost:5500`.
- Supabase project from `js/config.js`. Two test accounts, called A and B here. No passwords, emails or personal data in this file.
- Account A starts with an empty diary. Browser DevTools open (Console for errors, Network → Offline for steps 19–22).
- Run by: İdil Karadeniz · Date: 17 December 2026 · Browser: scripted run in Node 24 + jsdom 25 (see "Live run" below)

### Add, search, recommendations

| # | Step | Expected | Observed | Owner if it fails |
|---|---|---|---|---|
| 1 | A signs in | Diary: "0 films logged", "No films yet" | Pass: "0 films logged", "No films yet" | Cihad / Çağrı |
| 2 | Open Recommendations | "Start with these": The Shawshank Redemption, Spirited Away, The Grand Budapest Hotel | Pass: Start with these: The Shawshank Redemption, Spirited Away, The Grand Budapest Hotel | İdil |
| 3 | Add movie: blank title, year 2016, rating 11, watched date tomorrow; save | Title, rating and date errors; focus on title; nothing saved | Pass: title, rating and date errors; focus on title; 0 rows in Supabase | İdil |
| 4 | Fix it: Arrival, 2016, Sci-Fi, 2026-10-14, 9, note "A-note"; press Save twice quickly | Back on the diary with "Movie saved."; exactly 1 Arrival card, note shown | Pass: "Movie saved."; 1 Arrival row in Supabase, note shown | İdil |
| 5 | Reload the diary (F5) | Arrival still there: it is stored in Supabase | Pass: Arrival read back from Supabase | Cihad |
| 6 | Add Whiplash, 2014, Drama, 2026-11-02, 8 | "2 films logged", Whiplash first (newer watch date) | Pass: "2 films logged", Whiplash first | İdil / Çağrı |
| 7 | Open Recommendations | "Picked for you", "Because you rated Sci-Fi highly." (1–1 tie, Sci-Fi is first in the catalog): Moon, Contact, Gattaca | Pass: "Because you rated Sci-Fi highly.": Moon, Contact, Gattaca | İdil |
| 8 | Diary: search `arr` | Only Arrival, with "A-note" on the card | Pass: only Arrival, "A-note" shown | İdil / Çağrı |
| 9 | Search `ARR` + genre Drama | "No matches", text `No Drama films in your diary match “ARR”.` | Pass: `No Drama films in your diary match “ARR”.` | İdil / Çağrı |
| 10 | Clear filters | Both cards, search box empty, genre "All genres" | Pass: both cards, search empty, "All genres" | Çağrı |

### Edit, delete, recommendations again

| # | Step | Expected | Observed | Owner if it fails |
|---|---|---|---|---|
| 11 | Edit Arrival: rating 9 → 7, note "A-note edited"; save | "Movie saved.", still 2 cards, Arrival shows 7 and the new note | Pass: "Movie saved.", 2 cards, stored rating 7, new note shown | İdil |
| 12 | Open Recommendations | "Because you rated Drama highly.": The Shawshank Redemption, Moonlight, Manchester by the Sea (Whiplash is skipped, it is watched) | Pass: Drama: The Shawshank Redemption, Moonlight, Manchester by the Sea | İdil |
| 13 | Edit Whiplash: rating 8 → 7; open Recommendations | "Start with these": the three default picks again | Pass: "Start with these", default picks | İdil |
| 14 | Search `edited` | No match: search looks at the title only, not the note | Pass: "No matches" | İdil |
| 15 | Delete Whiplash → "Keep movie" | Nothing deleted, focus back on Whiplash's Delete button | Pass: 2 rows, focus on Whiplash's Delete | İdil / Çağrı |
| 16 | Search `whip`, delete Whiplash → "Delete movie" | Card gone, "No matches" (not "No films yet"), "1 film logged", "Movie deleted." | Pass: "No matches", "1 film logged", "Movie deleted."; 1 row in Supabase | İdil / Çağrı |
| 17 | Clear filters, then reload | Only Arrival; Whiplash does not come back | Pass: only Arrival before and after reload | İdil / Cihad |
| 18 | Edit Arrival back to 9; open Recommendations | Sci-Fi again: Moon, Contact, Gattaca | Pass: Sci-Fi: Moon, Contact, Gattaca | İdil |

### Errors (FR-07)

| # | Step | Expected | Observed | Owner if it fails |
|---|---|---|---|---|
| 19 | Offline: add a movie and save | "Movie not saved. Check your connection and try again."; typed text kept; no card added after going online | Pass: save error shown, text kept, still 1 row after going online | İdil |
| 20 | Offline: delete Arrival → "Delete movie" | "Movie not deleted. Check your connection and try again."; card stays | Pass: delete error shown, card stays | İdil |
| 21 | Offline: open Recommendations | Error state, no list | Pass: error state, no list | İdil |
| 22 | Online: open `movie.html?id=` with Whiplash's old id (from step 16) | "This movie isn’t in your diary. It may have been deleted."; fields locked | Pass: not-found message, fields locked | İdil |
| 23 | Sign out, sign in as B, open the diary and Recommendations | None of A's films or notes; recommendations from B's diary only | Pass: B sees only Moonlight; recs Whiplash, The Shawshank Redemption, Manchester by the Sea; A's Arrival link shows the not-found message | Cihad |
| 24 | Whole run | No red errors in the Console | Pass: no page errors | All |

Account switching was already checked by Cihad on 14–15 December (`docs/data.md`); step 23 only repeats it on the final build.

### Simulated run (17 December)

Before the browser run, all 24 steps were run in Node with jsdom on the real pages (`diary.html`, `movie.html`, `recommendations.html`) and the real modules (`form.js`, `diary.js`, `diary-actions.js`, `search.js`, `recommendations.js`, `data.js`). Only `js/entries.js` was replaced by an in-memory store with on-demand failures, so Supabase, sign-in, RLS, Bootstrap's modal animation and the network are **not** covered.

Result: 24/24 as expected, no page errors. Same expected values as the tables above (for example step 9: `No Drama films in your diary match “ARR”.`; step 12: The Shawshank Redemption, Moonlight, Manchester by the Sea; step 16: "1 film logged", "No matches", "Movie deleted.").

### Live run (17 December)

The "Observed" columns above come from this run. All 24 steps were run on the merged build (`main` = `development`) against the **live Supabase project**, with two new test accounts A and B (email confirmation is off, so they signed in right away). The real pages and all real modules were used, including `entries.js`, `client.js` and supabase-js; only the browser was replaced by jsdom. "Offline" means every network request was made to fail. Step 23 also opened A's Arrival link as B and got the not-found message, so RLS hid A's row.

Result: 24/24 passed, no page errors. The test rows were deleted afterwards; the two test accounts stay in the project.

Not covered: Bootstrap's modal animation, CSS layout and DevTools' own offline mode. Steps 0–6 of the demo in section 9 were run in a real browser on the same day.

## 9. Demo script (day 09)

About 3 minutes. Flow: add → search → recommend → edit → delete. One person drives, one person reads the notes. Another team member should follow the same steps on their own account and see the same three recommendations and the same delete result.

### Start data (demo account)

Prepare this before the demo, and check it again on presentation day (day 10):

| Title | Year | Genre | Watched on | Rating | Note |
|---|---|---|---|---|---|
| Whiplash | 2014 | Drama | 2026-11-02 | 7 | — |
| Get Out | 2017 | Horror | 2026-11-20 | 6 | — |

- Not in the diary: Arrival, Moon, Contact, Gattaca, The Shawshank Redemption, Spirited Away, The Grand Budapest Hotel.
- No entry is rated 8 or higher, so the recommendations start from the default picks.
- Search box empty, genre "All genres". Signed in before the demo starts; the browser zoom makes the cards readable from the back of the room.

### Steps

| # | Do | Show on screen | Say |
|---|---|---|---|
| 1 | Open My Diary | "2 films logged": Get Out, Whiplash | "This is a personal film diary. Each user sees only their own entries." |
| 2 | Open Recommendations | "Start with these": The Shawshank Redemption, Spirited Away, The Grand Budapest Hotel | "Nothing is rated 8 or higher yet, so SceneNote starts with well-known picks." |
| 3 | Add movie: Arrival, 2016, Sci-Fi, today's date, 9, note "Language as a time machine." First press Save with the title empty | Title error under the field; nothing saved | "The form checks every field before saving." |
| 4 | Fill in the title, save | Diary: "Movie saved.", "3 films logged", Arrival first | — |
| 5 | Open Recommendations | "Picked for you", "Because you rated Sci-Fi highly.": Moon, Contact, Gattaca | **Change 1.** "Arrival is the only film rated 8 or higher, so its genre wins. We suggest Sci-Fi films from our catalog that are not in the diary yet, up to three." |
| 6 | Diary: search `arr`, then choose Drama | `arr`: only Arrival, with its note. `arr` + Drama: "No Drama films in your diary match “arr”." | "Search looks at the title; the genre filter narrows it further." |
| 7 | Clear filters. Edit Arrival: rating 9 → 7, save | "Movie saved.", Arrival shows 7, still 3 films | — |
| 8 | Open Recommendations | "Start with these": the three default picks again | **Change 2.** "8 is the threshold. At 7, no genre counts, so we go back to the defaults." |
| 9 | Diary: Delete on Arrival → "Keep movie" | Nothing deleted | "Delete always asks first." |
| 10 | Delete on Arrival → "Delete movie" | "Movie deleted.", "2 films logged" | — |
| 11 | Search `arr` | "No matches": "No films in your diary match “arr”." | "It is really gone from the database, not just hidden." |

### When the recommendations change

- After step 4: a rating of 9 makes Sci-Fi the top genre (step 5).
- After step 7: lowering the rating to 7 removes the only 8+ entry, so the defaults come back (step 8).
- Deleting Arrival (step 10) does not change them again: it was already below 8.

The rule in one sentence: *SceneNote finds the genre you rated 8 or higher most often and suggests up to three catalog films of that genre you haven't logged yet; with no such rating, it shows three well-known picks.*

### If something goes wrong

- Save or delete shows "Check your connection…": check the Wi-Fi and repeat the step; the typed text is kept.
- The page is stuck on loading: reload once. If it persists, explain the remaining steps from this table and say what was expected.
- After the demo, Arrival must not be left in the diary: delete it so the start data is ready for the next run.

### Run log

| Date | Run by | Followed by | Same three picks and delete result? | Notes |
|---|---|---|---|---|
| 17 December | İdil (browser, steps 0–6) | Live re-run of steps 7–11 in Node (below) | Yes | Real Supabase project, İdil's own account. Arrival was saved with another watch date and no note; the steps do not depend on them. |

Details of the 17 December run:

| Step | Observed | Result |
|---|---|---|
| Start data | Whiplash 7 and Get Out 6 added; "2 films logged" | Pass |
| 2 | "Start with these": The Shawshank Redemption, Spirited Away, The Grand Budapest Hotel | Pass |
| 3–4 | Blank title: "Enter the movie title."; then Arrival saved, "3 films logged" | Pass |
| 5 | "Picked for you", "Because you rated Sci-Fi highly.": Moon, Contact, Gattaca | Pass |
| 6 | `arr`: only Arrival; `arr` + Drama: "No matches"; Clear filters: all three cards | Pass |
| 7 | "Edit movie" with Arrival's fields; 9 → 7 saved, "Movie saved.", still "3 films logged", stored rating 7 | Pass |
| 8 | "Start with these" with the three default picks | Pass |
| 9 | "Keep movie": still 3 entries | Pass |
| 10 | "Movie deleted.", "2 films logged", Arrival gone from Supabase | Pass |
| 11 | After reload, `arr`: "No films in your diary match “arr”." | Pass |
| Extra | Arrival's old edit link: "This movie isn’t in your diary. It may have been deleted."; no page errors | Pass |

Steps 0–6 were done by hand in the browser. Steps 7–11 were run against the same live project and account with the real page modules (`form.js`, `diary.js`, `diary-actions.js`, `search.js`, `recommendations.js`, `entries.js`, `client.js`) in Node with jsdom, because the browser was not available to the person running them; Bootstrap's modal animation was stubbed. The account is back to the start data (Whiplash 7, Get Out 6).
