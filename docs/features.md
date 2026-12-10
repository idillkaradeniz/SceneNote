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

### Markup the form expects

Input `name` attributes match the `movie_entries` columns. The form uses `novalidate` so JavaScript shows the messages.

| Field | Element | Error element |
|---|---|---|
| Title | `<input name="title">` | `<div class="invalid-feedback" data-error-for="title">` |
| Release year | `<input name="release_year" type="number">` | `data-error-for="release_year"` |
| Genre | `<select name="genre">`, options from `fillGenreOptions(select)` | `data-error-for="genre"` |
| Date watched | `<input name="watched_on" type="date">` | `data-error-for="watched_on"` |
| Rating | `<input name="rating" type="number" min="1" max="10" step="1">` | `data-error-for="rating"` |
| Note | `<textarea name="note">` | `data-error-for="note"` |

Invalid inputs get Bootstrap's `is-invalid` class and `aria-invalid="true"`, and the first invalid input receives focus.

### Rules

| Field | Rule | Message |
|---|---|---|
| `title` | Trimmed, required, at most 200 characters | Enter the movie title. |
| `release_year` | 4-digit whole number from 1888 to next year | Enter a year between 1888 and 2027. |
| `genre` | One value from `GENRES` | Choose a genre from the list. |
| `watched_on` | Real `YYYY-MM-DD` date, not in the future, not before the release year | Enter a valid date. / The watch date cannot be in the future. |
| `rating` | Whole number 1–10 | Rating must be a whole number from 1 to 10. |
| `note` | Optional, trimmed, at most 500 characters | Note must be 500 characters or fewer. |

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
| `CATALOG` | Fixed list of 32 movies (`title`, `release_year`, `genre`), 4 per genre |
| `GENRES` | Genres in first-appearance order: Sci-Fi, Drama, Comedy, Thriller, Animation, Horror, Romance, Action |
| `DEFAULT_PICKS` | Ordered fallback list used when there is no high rating |
| `isValidGenre(genre)` | `true` only for a value in `GENRES` |
| `movieKey(title, year)` | Identity used to check whether a movie is already in the diary |
| `getCatalogByGenre(genre)` | Catalog movies of one genre, in catalog order |

The Sci-Fi group is Arrival, Moon, Contact and Gattaca, so after Arrival is logged the other three are still available.

### Decisions

- **One genre spelling.** The form's genre options are built from `GENRES`. The value stored in the diary is the same string as in the catalog (`Sci-Fi`, not `Science fiction`).
- **Already watched.** A catalog movie counts as watched when a diary entry has the same trimmed, lower-case title and the same release year: `movieKey("  arrival ", 2016) === movieKey("Arrival", 2016)`.
- **Tie between genres.** If two genres have the same number of entries rated 8–10, the genre that appears first in the catalog wins.
- **Default picks.** With no entry rated 8 or higher, the first three unwatched movies from `DEFAULT_PICKS` are shown: The Shawshank Redemption, Spirited Away, The Grand Budapest Hotel, Mad Max: Fury Road, Get Out.
- **Order.** Recommendations follow catalog order.
- **Fewer candidates.** If fewer than three movies are available, show the ones that are left. If none are left, show an empty-state message.

### Acceptance check (day 02)

| Check | Expected |
|---|---|
| Arrival (2016) is in the diary, Sci-Fi movies not watched | Moon, Contact, Gattaca |
| Every genre in the catalog is in `GENRES` and vice versa | Yes |
| No duplicate `movieKey` in the catalog | Yes |
| Every default pick exists in the catalog | Yes |
