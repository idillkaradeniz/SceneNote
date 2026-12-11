// Run from the project root with: node --test
import { test } from "node:test";
import assert from "node:assert/strict";
import { CATALOG, GENRES, DEFAULT_PICKS, isValidGenre, movieKey, getCatalogByGenre } from "../js/catalog.js";

// The genre <select> options in movie.html and diary.html (docs/ui.md).
const UI_GENRES = ["Action", "Animation", "Comedy", "Documentary", "Drama", "Horror", "Romance", "Sci-Fi", "Thriller"];

test("catalog genres match the genre options in the UI", () => {
  assert.deepEqual([...GENRES].sort(), [...UI_GENRES].sort());
});

test("every genre has 4 catalog movies", () => {
  for (const genre of GENRES) {
    assert.equal(getCatalogByGenre(genre).length, 4, genre);
  }
});

test("Arrival watched leaves Moon, Contact, Gattaca", () => {
  const watched = new Set([movieKey("Arrival", 2016)]);
  const left = getCatalogByGenre("Sci-Fi")
    .filter((movie) => !watched.has(movieKey(movie.title, movie.release_year)))
    .map((movie) => movie.title);
  assert.deepEqual(left, ["Moon", "Contact", "Gattaca"]);
});

test("no duplicate title + year", () => {
  const keys = CATALOG.map((movie) => movieKey(movie.title, movie.release_year));
  assert.equal(new Set(keys).size, keys.length);
});

test("default picks exist in the catalog", () => {
  assert.equal(DEFAULT_PICKS.length, 5);
  for (const pick of DEFAULT_PICKS) assert.ok(CATALOG.includes(pick), pick.title);
});

test("movieKey ignores case and spaces but not year", () => {
  assert.equal(movieKey("  arrival ", "2016"), movieKey("Arrival", 2016));
  assert.notEqual(movieKey("Arrival", 1990), movieKey("Arrival", 2016));
});

test("only exact genre spellings are valid", () => {
  assert.equal(isValidGenre("Sci-Fi"), true);
  assert.equal(isValidGenre("Documentary"), true);
  assert.equal(isValidGenre("Science fiction"), false);
  assert.equal(isValidGenre("sci-fi"), false);
});

test("catalog cannot be changed at runtime", () => {
  assert.ok(Object.isFrozen(CATALOG));
  assert.ok(Object.isFrozen(CATALOG[0]));
});
