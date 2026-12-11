// SceneNote movie form: reading and validating the Add / Edit Movie form.
//
// Markup is defined in movie.html (selectors: docs/ui.md).
// Input names match the movie_entries columns: title, release_year, genre,
// watched_on, rating, note. Each field has an error element with the id
// "<field>-error", e.g. <div id="title-error" class="invalid-feedback"></div>.

import { isValidGenre } from "./catalog.js";

export const FIELD_NAMES = ["title", "release_year", "genre", "watched_on", "rating", "note"];

export const MIN_RELEASE_YEAR = 1888;
export const TITLE_MAX_LENGTH = 200;
export const NOTE_MAX_LENGTH = 280;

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

export function readMovieForm(form) {
  const raw = {};
  for (const name of FIELD_NAMES) {
    raw[name] = form.elements.namedItem(name)?.value ?? "";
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
    const message = form.querySelector(`#${name}-error`);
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
    const message = form.querySelector(`#${name}-error`);
    if (message) message.textContent = text;
  }
  firstInvalid?.focus();
}

// Validates on submit. onValid(fields) is called only when every field is valid,
// so an invalid form never reaches the save call. While an async onValid is still
// running, further submits are ignored, so one click saves one entry.
export function attachMovieForm(form, onValid) {
  let busy = false;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (busy) return;
    const result = validateMovieFields(readMovieForm(form));
    if (!result.ok) {
      showFormErrors(form, result.errors);
      return;
    }
    clearFormErrors(form);
    busy = true;
    try {
      await onValid(result.fields);
    } finally {
      busy = false;
    }
  });
}

// ---- Page (movie.html) ----

export const FLASH_KEY = "sn:flash";
export const SAVE_ERROR_TEXT = "Movie not saved. Check your connection and try again.";

export function showMessage(element, text, tone) {
  element.textContent = text;
  element.dataset.tone = tone;
  element.hidden = false;
}

export const NOT_FOUND_TEXT = "This movie isn’t in your diary. It may have been deleted.";
export const LOAD_ERROR_TEXT = "This movie didn’t load. Check your connection and reload the page.";

export function fillMovieForm(form, entry) {
  for (const name of FIELD_NAMES) {
    const input = form.elements.namedItem(name);
    if (input) input.value = entry[name] ?? "";
  }
}

// Add mode without entryId, edit mode with it (movie.html?id=<id>).
// data: { getEntry, createEntry, updateEntry } with the contract in docs/features.md.
// navigate: (url) => void. storage: sessionStorage-like object for the flash message.
export async function initMovieFormPage(doc, { entryId = null, getEntry, createEntry, updateEntry, navigate, storage }) {
  const form = doc.querySelector("#movie-form");
  const fieldset = doc.querySelector("#movie-fields");
  const message = doc.querySelector("#form-message");

  if (entryId) {
    doc.querySelector("#form-title").textContent = "Edit movie";
    doc.title = "Edit movie · SceneNote";
    fieldset.disabled = true;
    let entry;
    try {
      entry = await getEntry(entryId);
    } catch (error) {
      console.error("SceneNote: movie not loaded", error);
      showMessage(message, LOAD_ERROR_TEXT, "error");
      return;
    }
    if (!entry) {
      showMessage(message, NOT_FOUND_TEXT, "error");
      return;
    }
    fillMovieForm(form, entry);
    fieldset.disabled = false;
  }

  attachMovieForm(form, async (fields) => {
    message.hidden = true;
    fieldset.disabled = true;
    try {
      if (entryId) {
        await updateEntry(entryId, fields);
      } else {
        await createEntry(fields);
      }
    } catch (error) {
      console.error("SceneNote: movie not saved", error);
      fieldset.disabled = false;
      showMessage(message, SAVE_ERROR_TEXT, "error");
      return;
    }
    storage.setItem(FLASH_KEY, JSON.stringify({ text: "Movie saved.", tone: "success" }));
    navigate("diary.html");
  });
}

if (typeof document !== "undefined" && document.body?.dataset.page === "movie") {
  const { getEntry, createEntry, updateEntry } = await import("./data.js");
  await initMovieFormPage(document, {
    entryId: new URLSearchParams(window.location.search).get("id"),
    getEntry,
    createEntry,
    updateEntry,
    navigate: (url) => window.location.assign(url),
    storage: window.sessionStorage,
  });
}
