# SceneNote

**A Personal Movie Diary & Genre-Based Recommendation System**

Remember what you watched, preserve your thoughts, and discover your next film through simple, explainable recommendations.

> Web Programming · Final Project · 2026

**GitHub repository:** https://github.com/idillkaradeniz/SceneNote

---

## About the project

People often forget details about movies they watched months or years ago: the parts they enjoyed, their personal reactions, and even whether they have already seen a title. General rating websites focus on public reviews, while personal memories end up scattered across notes or are never recorded at all.

SceneNote is a browser-based personal movie diary. After signing in, users record a movie with its title, release year, genre, date watched, a 1–10 rating and a short personal note. They can revisit, search, edit and delete their own entries. A lightweight recommendation feature uses the genres a user rates highly to suggest unwatched titles from a small built-in movie catalog.

**Target audience:** movie enthusiasts, students and casual viewers who want a simple, private place to track films, remember their opinions and choose what to watch next, without a social platform.

### Example user journey

A user signs in, adds *Arrival*, rates it 9/10 and writes "Thoughtful science fiction; memorable ending." Later, searching for "Arrival" brings back the personal note. Because science fiction is rated highly, the Recommendations page suggests other unwatched science-fiction titles such as *Moon*, *Contact* and *Gattaca*.

---

## Features

| ID | Feature | Description |
|---|---|---|
| FR-01 | Account access | Register, sign in and sign out with email and password. A signed-in user sees only their own diary. |
| FR-02 | Create an entry | Save movie title, release year, one genre, date watched, rating from 1 to 10 and a short note. |
| FR-03 | Manage entries | View movie cards and edit or delete entries belonging to the signed-in user. |
| FR-04 | Search and filter | Search diary entries by movie title and filter by genre. |
| FR-05 | Basic recommendations | Use the most common genre among movies rated 8–10 and suggest up to 3 unwatched titles from a fixed catalog. |
| FR-06 | Responsive navigation | Login/Register, My Diary, Add/Edit Movie and Recommendations views, usable on mobile and desktop. |
| FR-07 | Validation and feedback | Require essential fields and show readable save, delete and error messages. |

### Out of scope

No custom Node.js server, AI API, external movie API, social features, photo uploads or public reviews. All recommendations are rule-based, not AI-generated.

---

## Screens

| Screen | Purpose |
|---|---|
| **A · Sign in & Register** | Email/password login with Supabase Auth. |
| **B · My Diary** | Personal dashboard: search, genre filter, movie cards with rating badges, edit and delete. |
| **C · Add / Edit Movie** | One form supports both creating and editing an entry. |
| **D · Recommendations** | "Because you rated Sci-Fi highly…" with up to three unwatched catalog titles. |

**User flow:** Sign in → My Diary (read / search) → Add or edit (save film + note) → Recommendations (based on saved ratings)

**Visual style:** dark navy navigation, purple action buttons and light cards. Each diary entry is drawn as a cinema ticket stub: the stub colour shows the genre and the large number the 1–10 rating. Recommendations are uncut "Admit one" tickets. Below 768 px the navigation moves to a bottom tab bar and the cards stack in one column.

---

## Recommendation rule

1. Take the diary entries rated **8 or higher**.
2. Find the genre with the **largest number** of those entries.
3. From the local catalog, select **up to three** titles of that genre that are **not already in the diary**.
4. If no entry is rated 8 or higher, show **three default catalog suggestions**.

This runs in the browser with ordinary JavaScript, not a trained AI model.

---

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | HTML5, CSS3, vanilla JavaScript, Bootstrap 5 |
| Managed backend | Supabase Auth and hosted PostgreSQL |
| Browser integration | Supabase JavaScript client, local movie catalog (`catalog.js`) |

### Architecture

```
Web browser                         Supabase JS client          Supabase services
HTML + CSS + Bootstrap      ──▶     (HTTPS calls)        ──▶    Authentication
JS forms, diary cards,                                          PostgreSQL database
search, filter, recommendations                                 Row Level Security
```

Recommendations run in the browser using a small local movie catalog.

---

## Data structure

| Source | Fields / behaviour |
|---|---|
| Supabase Auth | User ID and email, managed by the authentication service. |
| `movie_entries` | `id`, `user_id`, `title`, `release_year`, `genre`, `watched_on`, `rating` (integer 1–10), `note`, `created_at` |
| `catalog.js` | Small preset list: `title`, `release_year`, `genre` |
| Access rule | Only the matching `user_id` can read or modify an entry. |

**Privacy by design:** each movie entry stores its owner's user ID, and Row Level Security policies prevent one user from reading or changing another user's diary.

---

## Team

| Member | GitHub | Role | Responsibilities |
|---|---|---|---|
| Muhammed Çağrı Yıldız | [mcyai](https://github.com/mcyai) | Frontend & visual design | Wireframes, layout, dashboard cards, responsive CSS and navigation |
| Cihad Ahmed Üzümcü | [cihaduzumcu](https://github.com/cihaduzumcu) | Authentication & database | Supabase project, database table, signup/login, RLS policies |
| İdil Karadeniz | [idillkaradeniz](https://github.com/idillkaradeniz) | Movie interactions & suggestions | Add/edit form, validation, search and filter, genre-based recommendation logic |

Every member owns a clearly defined module and takes part in integration, manual testing, documentation and the final presentation.

---

## Development plan

| Week | Phase | Goals |
|---|---|---|
| W1 | Plan & design | Agree on data fields, create wireframes, static HTML/CSS screens |
| W2 | Accounts & storage | Supabase Auth, database table, RLS and basic data loading |
| W3 | Core features | CRUD, search, filters and recommendation logic |
| W4 | Test & present | Mobile checks, access-control tests, bug fixes, final demonstration |

### Branching workflow

- `main`: stable, presentation-ready code
- `development`: integration branch where finished features are merged
- `feature/<name>`: one branch per task, created from `development` and merged back through a pull request

---

## Getting started

The project has no build step and no packages to install.

1. Clone the repository.
   ```bash
   git clone https://github.com/idillkaradeniz/SceneNote.git
   cd SceneNote
   ```
2. Serve the folder on port 5500 (the Supabase project expects `http://localhost:5500`, for example in sign-up confirmation links).
   ```bash
   python3 -m http.server 5500   # macOS / Linux
   python -m http.server 5500    # Windows
   ```
   The VS Code Live Server extension also uses port 5500 by default. Opening the HTML files directly (`file://`) does not work, because the scripts are ES modules.
3. Open `http://localhost:5500`, create an account or sign in.
4. To try it on a phone, connect the phone to the same Wi-Fi, find the computer's local IP address (`ipconfig` on Windows, `ipconfig getifaddr en0` on macOS) and open `http://<that-ip>:5500`. Allow Python through the firewall if asked. The phone keeps its own session, so sign in there as well.

`js/config.js` already holds the Supabase project URL and its publishable (anon) key, which is safe in the browser because Row Level Security protects the data. The service_role key never goes into the repository.

### Documentation

| File | Owner | Contents |
|---|---|---|
| `docs/ui.md` | Çağrı | Screens, selectors, messages and states |
| `docs/data.md` | Cihad | `movie_entries` table, RLS, sign-in and the data functions |
| `docs/features.md` | İdil | Form validation, catalog, search, recommendations, acceptance checks and the demo script |

### Running the tests

The logic tests use Node's built-in test runner (Node 22.12 or newer), with no packages to install:

```bash
node --test
```
