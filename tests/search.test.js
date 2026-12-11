// Run from the project root with: node --test
import { test } from "node:test";
import assert from "node:assert/strict";
import { filterEntries, noResultsText, isFiltering, EMPTY_CRITERIA } from "../js/search.js";

const arrival = { id: "a", title: "Arrival", release_year: 2016, genre: "Sci-Fi", rating: 9, note: "Thoughtful sci-fi, memorable ending." };
const whiplash = { id: "w", title: "Whiplash", release_year: 2014, genre: "Drama", rating: 8, note: "Intense and inspiring." };
const diary = [arrival, whiplash];
const titles = (entries) => entries.map((entry) => entry.title);

test("empty query and all genres return every entry", () => {
  assert.deepEqual(titles(filterEntries(diary, EMPTY_CRITERIA)), ["Arrival", "Whiplash"]);
  assert.deepEqual(titles(filterEntries(diary, {})), ["Arrival", "Whiplash"]);
});

test("title search is partial and ignores case and outer spaces", () => {
  assert.deepEqual(titles(filterEntries(diary, { query: "ARR" })), ["Arrival"]);
  assert.deepEqual(titles(filterEntries(diary, { query: "  lash " })), ["Whiplash"]);
  assert.deepEqual(titles(filterEntries(diary, { query: "i" })), ["Arrival", "Whiplash"]);
  assert.deepEqual(filterEntries(diary, { query: "zzz" }), []);
});

test("genre filter is an exact match", () => {
  assert.deepEqual(titles(filterEntries(diary, { genre: "Drama" })), ["Whiplash"]);
  assert.deepEqual(filterEntries(diary, { genre: "sci-fi" }), []);
});

test("ARR + Sci-Fi finds Arrival, ARR + Drama finds nothing", () => {
  assert.deepEqual(titles(filterEntries(diary, { query: "ARR", genre: "Sci-Fi" })), ["Arrival"]);
  assert.deepEqual(filterEntries(diary, { query: "ARR", genre: "Drama" }), []);
});

test("search does not look inside notes", () => {
  assert.deepEqual(filterEntries(diary, { query: "inspiring" }), []);
});

test("found entry keeps its personal note", () => {
  const [found] = filterEntries(diary, { query: "arrival" });
  assert.equal(found.note, "Thoughtful sci-fi, memorable ending.");
});

test("filtering does not change the diary list", () => {
  const before = structuredClone(diary);
  const result = filterEntries(diary, { query: "ARR", genre: "Drama" });
  assert.notEqual(result, diary);
  assert.deepEqual(diary, before);
});

test("clearing the filters shows everything again", () => {
  filterEntries(diary, { query: "ARR", genre: "Sci-Fi" });
  assert.deepEqual(titles(filterEntries(diary, EMPTY_CRITERIA)), ["Arrival", "Whiplash"]);
});

test("isFiltering", () => {
  assert.equal(isFiltering(EMPTY_CRITERIA), false);
  assert.equal(isFiltering({ query: "   ", genre: "" }), false);
  assert.equal(isFiltering({ query: "arr", genre: "" }), true);
  assert.equal(isFiltering({ query: "", genre: "Drama" }), true);
});

test("no-results text names the search", () => {
  assert.equal(noResultsText({ query: " ARR ", genre: "Drama" }), "No Drama films in your diary match “ARR”.");
  assert.equal(noResultsText({ query: "zzz", genre: "" }), "No films in your diary match “zzz”.");
  assert.equal(noResultsText({ query: "", genre: "Horror" }), "No Horror films in your diary yet.");
  assert.equal(noResultsText(EMPTY_CRITERIA), "No films in your diary match this search.");
});
