// SceneNote recommendations (FR-05).
//
// Rule:
// 1. Take diary entries rated 8–10.
// 2. Count them per genre; the genre with the most entries wins.
//    On a tie, the genre that appears first in the catalog wins.
// 3. Suggest up to 3 catalog movies of that genre that are not in the diary,
//    in catalog order.
// 4. With no entry rated 8 or higher, suggest the first 3 unwatched DEFAULT_PICKS.
// A movie is "in the diary" when the trimmed, lower-case title and the
// release year match (movieKey).
//
// Page selectors are listed in docs/ui.md (recommendations.html).

import { CATALOG, GENRES, DEFAULT_PICKS, movieKey } from "./catalog.js";

export const HIGH_RATING = 8;
export const MAX_SUGGESTIONS = 3;

// Returns the genre with the most entries rated 8–10, or null if there are none.
export function topRatedGenre(entries, genreOrder = GENRES) {
  const counts = new Map();
  for (const entry of entries) {
    const rating = Number(entry.rating);
    if (rating >= HIGH_RATING && rating <= 10) {
      counts.set(entry.genre, (counts.get(entry.genre) ?? 0) + 1);
    }
  }

  const rank = (genre) => {
    const index = genreOrder.indexOf(genre);
    return index === -1 ? Infinity : index;
  };

  let best = null;
  for (const [genre, count] of counts) {
    const bestCount = best === null ? 0 : counts.get(best);
    if (count > bestCount || (count === bestCount && rank(genre) < rank(best))) {
      best = genre;
    }
  }
  return best;
}

// Returns { genre, movies }.
// genre is the winning genre, or null when default picks are used.
// movies has 0 to 3 catalog movies; 0 means everything eligible is already in the diary.
export function getRecommendations(entries, { catalog = CATALOG, defaults = DEFAULT_PICKS } = {}) {
  const watched = new Set(entries.map((entry) => movieKey(entry.title, entry.release_year)));
  const unwatched = (movie) => !watched.has(movieKey(movie.title, movie.release_year));

  const genreOrder = [...new Set(catalog.map((movie) => movie.genre))];
  const genre = topRatedGenre(entries, genreOrder);
  const candidates = genre === null ? defaults : catalog.filter((movie) => movie.genre === genre);

  return {
    genre,
    movies: candidates.filter(unwatched).slice(0, MAX_SUGGESTIONS),
  };
}

export function describeRecommendations({ genre }) {
  if (genre === null) {
    return {
      heading: "Start with these",
      reason: "You haven’t rated a movie 8 or higher yet.",
    };
  }
  return {
    heading: "Picked for you",
    reason: `Because you rated ${genre} highly.`,
  };
}

// ---- Page ----

function showOnly(elements, visible) {
  for (const element of elements) {
    if (element) element.hidden = element !== visible;
  }
}

export function renderRecommendations(doc, result) {
  const list = doc.querySelector("#rec-list");
  const empty = doc.querySelector("#rec-empty");
  const template = doc.querySelector("#rec-card-template");
  const { heading, reason } = describeRecommendations(result);

  doc.querySelector("#rec-heading").textContent = heading;
  doc.querySelector("#rec-reason").textContent = reason;

  const cards = result.movies.map((movie) => {
    const card = template.content.cloneNode(true);
    card.querySelector(".ticket").dataset.genre = movie.genre;
    for (const field of ["title", "release_year", "genre"]) {
      for (const element of card.querySelectorAll(`[data-field="${field}"]`)) {
        element.textContent = movie[field];
      }
    }
    return card;
  });
  list.replaceChildren(...cards);

  showOnly([list, empty, doc.querySelector("#rec-loading"), doc.querySelector("#rec-error")],
    cards.length > 0 ? list : empty);
}

// loadEntries: async function returning the signed-in user's diary entries.
export async function initRecommendationsPage(doc, loadEntries) {
  const list = doc.querySelector("#rec-list");
  const loading = doc.querySelector("#rec-loading");
  const error = doc.querySelector("#rec-error");
  const empty = doc.querySelector("#rec-empty");

  showOnly([list, empty, loading, error], loading);
  try {
    const entries = await loadEntries();
    renderRecommendations(doc, getRecommendations(entries));
  } catch (err) {
    console.error("Recommendations could not load the diary:", err);
    showOnly([list, empty, loading, error], error);
  }
}

if (typeof document !== "undefined" && document.body?.dataset.page === "recommendations") {
  initRecommendationsPage(document, async () => {
    const { listEntries } = await import("./entries.js");
    return listEntries();
  });
}
