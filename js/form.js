// SceneNote movie form: reading and validating the Add / Edit Movie form.
//
// Expected form markup (input names match the movie_entries columns):
//   <form id="movie-form" novalidate>
//     <input  name="title">
//     <input  name="release_year" type="number">
//     <select name="genre">            (options built with fillGenreOptions)
//     <input  name="watched_on"   type="date">
//     <input  name="rating"       type="number" min="1" max="10" step="1">
//     <textarea name="note">
//   </form>
// Each field may have an error element: <div class="invalid-feedback" data-error-for="title"></div>

import { GENRES, isValidGenre } from "./catalog.js";

export const FIELD_NAMES = ["title", "release_year", "genre", "watched_on", "rating", "note"];

export const MIN_RELEASE_YEAR = 1888;
export const TITLE_MAX_LENGTH = 200;
export const NOTE_MAX_LENGTH = 500;

// Today's date in the user's local time zone, as YYYY-MM-DD.
export function todayString(now = new Date()) {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function isRealDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

// Validates raw form values (strings).
// Returns { ok: true, fields } with cleaned values ready for createEntry / updateEntry,
// or { ok: false, errors } where errors maps a field name to a message for the user.
export function validateMovieFields(raw, { today = todayString() } = {}) {
  const errors = {};
  const text = (name) => String(raw?.[name] ?? "").trim();

  const title = text("title");
  if (!title) {
    errors.title = "Enter the movie title.";
  } else if (title.length > TITLE_MAX_LENGTH) {
    errors.title = `Title must be ${TITLE_MAX_LENGTH} characters or fewer.`;
  }

  const maxYear = Number(today.slice(0, 4)) + 1;
  const yearText = text("release_year");
  const releaseYear = Number(yearText);
  if (!yearText) {
    errors.release_year = "Enter the release year.";
  } else if (!/^\d{4}$/.test(yearText) || releaseYear < MIN_RELEASE_YEAR || releaseYear > maxYear) {
    errors.release_year = `Enter a year between ${MIN_RELEASE_YEAR} and ${maxYear}.`;
  }

  const genre = text("genre");
  if (!genre) {
    errors.genre = "Choose a genre.";
  } else if (!isValidGenre(genre)) {
    errors.genre = "Choose a genre from the list.";
  }

  const watchedOn = text("watched_on");
  if (!watchedOn) {
    errors.watched_on = "Enter the date you watched the movie.";
  } else if (!isRealDate(watchedOn)) {
    errors.watched_on = "Enter a valid date.";
  } else if (watchedOn > today) {
    errors.watched_on = "The watch date cannot be in the future.";
  } else if (!errors.release_year && Number(watchedOn.slice(0, 4)) < releaseYear) {
    errors.watched_on = "The watch date cannot be before the release year.";
  }

  const ratingText = text("rating");
  const rating = Number(ratingText);
  if (!ratingText) {
    errors.rating = "Enter a rating from 1 to 10.";
  } else if (!/^\d+$/.test(ratingText) || rating < 1 || rating > 10) {
    errors.rating = "Rating must be a whole number from 1 to 10.";
  }

  const note = text("note");
  if (note.length > NOTE_MAX_LENGTH) {
    errors.note = `Note must be ${NOTE_MAX_LENGTH} characters or fewer.`;
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    fields: {
      title,
      release_year: releaseYear,
      genre,
      watched_on: watchedOn,
      rating,
      note,
    },
  };
}

// ---- DOM helpers ----

export function fillGenreOptions(select, placeholder = "Choose a genre") {
  select.replaceChildren(new Option(placeholder, ""));
  for (const genre of GENRES) {
    select.append(new Option(genre, genre));
  }
}

export function readMovieForm(form) {
  const data = new FormData(form);
  const raw = {};
  for (const name of FIELD_NAMES) {
    raw[name] = data.get(name) ?? "";
  }
  return raw;
}

export function clearFormErrors(form) {
  for (const name of FIELD_NAMES) {
    const input = form.elements.namedItem(name);
    if (input) {
      input.classList.remove("is-invalid");
      input.removeAttribute("aria-invalid");
    }
    const message = form.querySelector(`[data-error-for="${name}"]`);
    if (message) message.textContent = "";
  }
}

export function showFormErrors(form, errors) {
  clearFormErrors(form);
  let firstInvalid = null;
  for (const [name, text] of Object.entries(errors)) {
    const input = form.elements.namedItem(name);
    if (input) {
      input.classList.add("is-invalid");
      input.setAttribute("aria-invalid", "true");
      firstInvalid ??= input;
    }
    const message = form.querySelector(`[data-error-for="${name}"]`);
    if (message) message.textContent = text;
  }
  firstInvalid?.focus();
}

// Validates on submit. onValid(fields) is called only when every field is valid,
// so an invalid form never reaches the save call.
export function attachMovieForm(form, onValid) {
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const result = validateMovieFields(readMovieForm(form));
    if (!result.ok) {
      showFormErrors(form, result.errors);
      return;
    }
    clearFormErrors(form);
    onValid(result.fields);
  });
}
