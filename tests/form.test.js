// Run from the project root with: node --test
import { test } from "node:test";
import assert from "node:assert/strict";
import { validateMovieFields, todayString } from "../js/form.js";

const TODAY = "2026-12-11";

const arrival = {
  title: "  Arrival ",
  release_year: "2016",
  genre: "Sci-Fi",
  watched_on: "2026-10-14",
  rating: "9",
  note: " Thoughtful sci-fi, memorable ending. ",
};

const check = (changes) => validateMovieFields({ ...arrival, ...changes }, { today: TODAY });

test("valid Arrival draft produces contract fields", () => {
  assert.deepEqual(check({}), {
    ok: true,
    fields: {
      title: "Arrival",
      release_year: 2016,
      genre: "Sci-Fi",
      watched_on: "2026-10-14",
      rating: 9,
      note: "Thoughtful sci-fi, memorable ending.",
    },
  });
});

test("note is optional", () => {
  const result = check({ note: "" });
  assert.equal(result.ok, true);
  assert.equal(result.fields.note, "");
});

test("blank title is rejected", () => {
  assert.equal(check({ title: "   " }).errors.title, "Enter the movie title.");
});

test("missing watch date is rejected", () => {
  assert.equal(check({ watched_on: "" }).errors.watched_on, "Enter the date you watched the movie.");
});

test("rating accepts 1 and 10", () => {
  assert.equal(check({ rating: "1" }).ok, true);
  assert.equal(check({ rating: "10" }).ok, true);
});

test("rating rejects 0, 11, 8.5 and text", () => {
  for (const rating of ["0", "11", "8.5", "-3", "nine"]) {
    const result = check({ rating });
    assert.equal(result.ok, false, `rating ${rating}`);
    assert.equal(result.errors.rating, "Rating must be a whole number from 1 to 10.");
  }
  assert.equal(check({ rating: "" }).errors.rating, "Enter a rating from 1 to 10.");
});

test("release year must be a real 4-digit year up to next year", () => {
  assert.equal(check({ release_year: "1888", watched_on: "2026-01-01" }).ok, true);
  assert.equal(check({ release_year: "2027", watched_on: "2026-01-01" }).errors.watched_on,
    "The watch date cannot be before the release year.");
  for (const release_year of ["1887", "2028", "16", "2016.5", "abcd"]) {
    assert.equal(check({ release_year }).errors.release_year, "Enter a year between 1888 and 2027.");
  }
  assert.equal(check({ release_year: "" }).errors.release_year, "Enter the release year.");
});

test("genre must be one catalog genre", () => {
  assert.equal(check({ genre: "" }).errors.genre, "Choose a genre.");
  assert.equal(check({ genre: "Science fiction" }).errors.genre, "Choose a genre from the list.");
  assert.equal(check({ genre: "sci-fi" }).errors.genre, "Choose a genre from the list.");
});

test("watch date must be real, not in the future", () => {
  assert.equal(check({ watched_on: "2026-02-30" }).errors.watched_on, "Enter a valid date.");
  assert.equal(check({ watched_on: "14.10.2026" }).errors.watched_on, "Enter a valid date.");
  assert.equal(check({ watched_on: "2026-12-12" }).errors.watched_on, "The watch date cannot be in the future.");
  assert.equal(check({ watched_on: TODAY }).ok, true);
  assert.equal(check({ watched_on: "2015-05-01" }).errors.watched_on,
    "The watch date cannot be before the release year.");
});

test("overlong title and note are rejected", () => {
  assert.ok(check({ title: "x".repeat(201) }).errors.title);
  assert.ok(check({ note: "x".repeat(281) }).errors.note);
  assert.equal(check({ note: "x".repeat(280) }).ok, true);
});

test("all errors are reported together", () => {
  const result = validateMovieFields({}, { today: TODAY });
  assert.equal(result.ok, false);
  assert.deepEqual(Object.keys(result.errors).sort(),
    ["genre", "rating", "release_year", "title", "watched_on"]);
});

test("todayString uses local date", () => {
  assert.equal(todayString(new Date(2026, 0, 5, 23, 30)), "2026-01-05");
});
