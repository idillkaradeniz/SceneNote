// Run from the project root with: node --test
// Checks that the temporary data layer follows the contract in docs/features.md.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createMockStore } from "../js/entries-mock.js";

function memory() {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
}

const arrival = { title: "Arrival", release_year: 2016, genre: "Sci-Fi", watched_on: "2026-10-14", rating: 9, note: "Thoughtful sci-fi, memorable ending." };

test("createEntry saves the fields and adds id, user_id, created_at", async () => {
  const store = createMockStore({ storage: memory(), delay: 0 });
  const saved = await store.createEntry({ ...arrival, user_id: "someone-else" });
  assert.ok(saved.id);
  assert.equal(saved.user_id, "mock-user");
  assert.ok(saved.created_at);
  assert.equal(saved.note, arrival.note);
  assert.deepEqual(await store.listEntries(), [saved]);
});

test("getEntry returns null for an unknown id", async () => {
  const store = createMockStore({ storage: memory(), delay: 0 });
  assert.equal(await store.getEntry("missing"), null);
});

test("updateEntry changes the same entry instead of adding one", async () => {
  const store = createMockStore({ storage: memory(), delay: 0 });
  const saved = await store.createEntry(arrival);
  const updated = await store.updateEntry(saved.id, { rating: 10, note: "Even better." });
  assert.equal(updated.id, saved.id);
  assert.equal(updated.rating, 10);
  assert.equal((await store.listEntries()).length, 1);
  await assert.rejects(store.updateEntry("missing", { rating: 1 }));
});

test("deleteEntry removes the entry", async () => {
  const store = createMockStore({ storage: memory(), delay: 0 });
  const saved = await store.createEntry(arrival);
  await store.deleteEntry(saved.id);
  assert.deepEqual(await store.listEntries(), []);
  await assert.rejects(store.deleteEntry(saved.id));
});

test("sn:mock-fail makes the chosen operation reject without saving", async () => {
  const storage = memory();
  const store = createMockStore({ storage, delay: 0 });
  storage.setItem("sn:mock-fail", "create");
  await assert.rejects(store.createEntry(arrival), /Mock create failed/);
  storage.removeItem("sn:mock-fail");
  assert.deepEqual(await store.listEntries(), []);
});

test("listEntries shows the newest entry first", async () => {
  const store = createMockStore({ storage: memory(), delay: 0 });
  const first = await store.createEntry(arrival);
  await new Promise((resolve) => setTimeout(resolve, 5));
  const second = await store.createEntry({ ...arrival, title: "Moon", release_year: 2009 });
  assert.deepEqual((await store.listEntries()).map((entry) => entry.id), [second.id, first.id]);
});
