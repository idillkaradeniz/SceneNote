// SceneNote diary search and genre filter (FR-04).
//
// - Title search: case-insensitive, partial ("arr" finds "Arrival"), spaces around the query ignored.
// - Genre filter: exact match; "" means all genres.
// - Both conditions apply together.
// - Filtering never changes the original entry list.
//
// Page selectors are listed in docs/ui.md (diary.html). Cards are drawn by js/diary.js:
//
//   import { attachDiaryFilters, filterEntries, noResultsText } from "./search.js";
//   attachDiaryFilters(document, (criteria) => {
//     const visible = filterEntries(allEntries, criteria);
//     renderCards(visible);
//     if (allEntries.length > 0 && visible.length === 0) {
//       document.querySelector("#no-results-text").textContent = noResultsText(criteria);
//       // show #diary-no-results
//     }
//   });

export const EMPTY_CRITERIA = Object.freeze({ query: "", genre: "" });

function normalize(text) {
  return String(text ?? "").trim().toLowerCase();
}

export function isFiltering({ query = "", genre = "" } = {}) {
  return normalize(query) !== "" || genre !== "";
}

// Returns a new array with the entries that match both the title query and the genre.
export function filterEntries(entries, { query = "", genre = "" } = {}) {
  const needle = normalize(query);
  return entries.filter(
    (entry) =>
      (needle === "" || normalize(entry.title).includes(needle)) &&
      (genre === "" || entry.genre === genre)
  );
}

// Text for #no-results-text when the diary has entries but none match.
export function noResultsText({ query = "", genre = "" } = {}) {
  const trimmed = String(query).trim();
  if (trimmed && genre) return `No ${genre} films in your diary match “${trimmed}”.`;
  if (trimmed) return `No films in your diary match “${trimmed}”.`;
  if (genre) return `No ${genre} films in your diary yet.`;
  return "No films in your diary match this search.";
}

// ---- Page ----

export function readFilters(doc) {
  return {
    query: doc.querySelector("#search-input")?.value ?? "",
    genre: doc.querySelector("#genre-filter")?.value ?? "",
  };
}

export function clearFilters(doc) {
  const input = doc.querySelector("#search-input");
  const select = doc.querySelector("#genre-filter");
  if (input) input.value = "";
  if (select) select.value = "";
}

// Calls onChange(criteria) whenever the search text or genre changes,
// and after either "Clear filters" button is pressed.
// Returns a function that removes the listeners.
export function attachDiaryFilters(doc, onChange) {
  const form = doc.querySelector("#diary-filters");
  const input = doc.querySelector("#search-input");
  const select = doc.querySelector("#genre-filter");
  const notify = () => onChange(readFilters(doc));

  const onSubmit = (event) => {
    event.preventDefault();
    notify();
  };
  const onClick = (event) => {
    if (event.target.closest('[data-action="clear-filters"]')) {
      clearFilters(doc);
      notify();
      input?.focus();
    }
  };

  form?.addEventListener("submit", onSubmit);
  input?.addEventListener("input", notify);
  select?.addEventListener("change", notify);
  doc.addEventListener("click", onClick);

  return () => {
    form?.removeEventListener("submit", onSubmit);
    input?.removeEventListener("input", notify);
    select?.removeEventListener("change", notify);
    doc.removeEventListener("click", onClick);
  };
}
