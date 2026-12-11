// Run from the project root with: node --test
import { test } from "node:test";
import assert from "node:assert/strict";
import { getRecommendations, topRatedGenre, describeRecommendations } from "../js/recommendations.js";

const entry = (title, release_year, genre, rating) => ({ title, release_year, genre, rating });
const titles = (result) => result.movies.map((movie) => movie.title);

const arrival = entry("Arrival", 2016, "Sci-Fi", 9);
const whiplash = entry("Whiplash", 2014, "Drama", 8);

test("Arrival 9 as the only high rating suggests Moon, Contact, Gattaca", () => {
  const result = getRecommendations([arrival]);
  assert.equal(result.genre, "Sci-Fi");
  assert.deepEqual(titles(result), ["Moon", "Contact", "Gattaca"]);
});

test("empty diary uses the first three default picks", () => {
  const result = getRecommendations([]);
  assert.equal(result.genre, null);
  assert.deepEqual(titles(result), ["The Shawshank Redemption", "Spirited Away", "The Grand Budapest Hotel"]);
});

test("rating 7 does not count, rating 8 does", () => {
  assert.equal(getRecommendations([{ ...arrival, rating: 7 }]).genre, null);
  assert.equal(getRecommendations([{ ...arrival, rating: 8 }]).genre, "Sci-Fi");
  assert.equal(getRecommendations([{ ...arrival, rating: 10 }]).genre, "Sci-Fi");
});

test("ratings as strings are handled", () => {
  assert.equal(getRecommendations([{ ...arrival, rating: "9" }]).genre, "Sci-Fi");
});

test("genre with more high ratings wins", () => {
  const entries = [
    arrival,
    whiplash,
    entry("Moonlight", 2016, "Drama", 9),
  ];
  const result = getRecommendations(entries);
  assert.equal(result.genre, "Drama");
  assert.deepEqual(titles(result), ["The Shawshank Redemption", "Manchester by the Sea"]);
});

test("tie goes to the genre that appears first in the catalog", () => {
  assert.equal(topRatedGenre([whiplash, arrival]), "Sci-Fi");
  assert.equal(topRatedGenre([entry("Up", 2009, "Animation", 9), entry("Free Solo", 2018, "Documentary", 9)]), "Animation");
});

test("low ratings do not break a tie", () => {
  const entries = [whiplash, arrival, entry("Moonlight", 2016, "Drama", 5)];
  assert.equal(topRatedGenre(entries), "Sci-Fi");
});

test("watched default picks are skipped", () => {
  const entries = [entry("Spirited Away", 2001, "Animation", 6)];
  assert.deepEqual(titles(getRecommendations(entries)),
    ["The Shawshank Redemption", "The Grand Budapest Hotel", "Mad Max: Fury Road"]);
});

test("watched check ignores case and spaces but needs the same year", () => {
  const sameMovie = [{ ...arrival, title: "  aRRival " }, entry("moon ", 2009, "Sci-Fi", 6)];
  assert.deepEqual(titles(getRecommendations(sameMovie)), ["Contact", "Gattaca"]);

  const otherYear = [entry("Moon", 1990, "Sci-Fi", 9)];
  assert.deepEqual(titles(getRecommendations(otherYear)), ["Arrival", "Moon", "Contact"]);
});

test("a single remaining candidate is shown alone", () => {
  const entries = [arrival, entry("Moon", 2009, "Sci-Fi", 8), entry("Contact", 1997, "Sci-Fi", 7)];
  assert.deepEqual(titles(getRecommendations(entries)), ["Gattaca"]);
});

test("no candidates left gives an empty list", () => {
  const entries = [
    arrival,
    entry("Moon", 2009, "Sci-Fi", 8),
    entry("Contact", 1997, "Sci-Fi", 7),
    entry("Gattaca", 1997, "Sci-Fi", 6),
  ];
  const result = getRecommendations(entries);
  assert.equal(result.genre, "Sci-Fi");
  assert.deepEqual(result.movies, []);
});

test("no suggestion is ever already in the diary", () => {
  const entries = [arrival, whiplash, entry("The Shawshank Redemption", 1994, "Drama", 9)];
  const logged = new Set(entries.map((e) => `${e.title}|${e.release_year}`));
  for (const movie of getRecommendations(entries).movies) {
    assert.ok(!logged.has(`${movie.title}|${movie.release_year}`), movie.title);
  }
});

test("heading and reason text", () => {
  assert.deepEqual(describeRecommendations({ genre: "Sci-Fi" }),
    { heading: "Picked for you", reason: "Because you rated Sci-Fi highly." });
  assert.deepEqual(describeRecommendations({ genre: null }),
    { heading: "Start with these", reason: "You haven’t rated a movie 8 or higher yet." });
});
