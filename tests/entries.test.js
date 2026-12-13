// Run from the project root with: node --test
// Uses a fake Supabase client that records each query; RLS itself is checked in supabase/tests/rls_check.sql.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createEntriesStore, pickFields, DataError, TABLE, COLUMNS } from "../js/entries.js";
import { NotConfiguredError } from "../js/client.js";

const USER_A = "00000000-0000-4000-a000-00000000000a";
const ENTRY_ID = "11111111-1111-4111-8111-111111111111";

const arrivalRow = {
  id: ENTRY_ID,
  user_id: USER_A,
  title: "Arrival",
  release_year: 2016,
  genre: "Sci-Fi",
  watched_on: "2026-10-14",
  rating: 9,
  note: "Thoughtful sci-fi, memorable ending.",
  created_at: "2026-12-14T19:10:00+00:00",
};

// A query builder that records every call and resolves to `result` when awaited.
function fakeClient({ userId = USER_A, result = { data: null, error: null } } = {}) {
  const queries = [];
  const client = {
    queries,
    auth: {
      async getSession() {
        return { data: { session: userId ? { user: { id: userId } } : null }, error: null };
      },
    },
    from(table) {
      const calls = [["from", table]];
      queries.push(calls);
      const builder = {
        then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
      };
      for (const method of ["select", "insert", "update", "delete", "eq", "order", "maybeSingle", "single"]) {
        builder[method] = (...args) => {
          calls.push([method, ...args]);
          return builder;
        };
      }
      return builder;
    },
  };
  return client;
}

const storeWith = (client) => createEntriesStore({ getClient: async () => client });

// ── pickFields ─────────────────────────────────────────────────────
test("pickFields keeps only the form fields", () => {
  const input = { ...arrivalRow, extra: "x" };
  assert.deepEqual(pickFields(input), {
    title: "Arrival",
    release_year: 2016,
    genre: "Sci-Fi",
    watched_on: "2026-10-14",
    rating: 9,
    note: "Thoughtful sci-fi, memorable ending.",
  });
});

test("an empty note is stored as null", () => {
  assert.equal(pickFields({ note: "" }).note, null);
  assert.equal(pickFields({ note: "   " }).note, null);
  assert.equal(pickFields({ note: undefined }).note, null);
  assert.equal("note" in pickFields({ title: "Moon" }), false);
});

// ── listEntries ────────────────────────────────────────────────────
test("listEntries reads the signed-in user's rows, newest first", async () => {
  const client = fakeClient({ result: { data: [arrivalRow], error: null } });
  const entries = await storeWith(client).listEntries();
  assert.deepEqual(entries, [arrivalRow]);
  assert.deepEqual(client.queries[0], [
    ["from", TABLE],
    ["select", COLUMNS],
    ["eq", "user_id", USER_A],
    ["order", "created_at", { ascending: false }],
  ]);
});

test("listEntries returns an empty array for an empty diary", async () => {
  const client = fakeClient({ result: { data: [], error: null } });
  assert.deepEqual(await storeWith(client).listEntries(), []);
});

test("listEntries rejects when the database returns an error", async () => {
  const cause = { code: "PGRST301", message: "JWT expired" };
  const client = fakeClient({ result: { data: null, error: cause } });
  await assert.rejects(storeWith(client).listEntries(), (error) => {
    assert.ok(error instanceof DataError);
    assert.equal(error.cause, cause);
    assert.equal(error.code, "PGRST301");
    return true;
  });
});

test("every call rejects when nobody is signed in, without querying", async () => {
  const client = fakeClient({ userId: null });
  const store = storeWith(client);
  for (const call of [() => store.listEntries(), () => store.getEntry(ENTRY_ID), () => store.createEntry(arrivalRow)]) {
    await assert.rejects(call(), (error) => error instanceof DataError && error.code === "not_signed_in");
  }
  assert.equal(client.queries.length, 0);
});

test("calls reject when Supabase is not configured", async () => {
  const store = createEntriesStore({
    getClient: async () => {
      throw new NotConfiguredError();
    },
  });
  await assert.rejects(store.listEntries(), NotConfiguredError);
});

// ── getEntry ───────────────────────────────────────────────────────
test("getEntry asks for one row by id and owner", async () => {
  const client = fakeClient({ result: { data: arrivalRow, error: null } });
  assert.deepEqual(await storeWith(client).getEntry(ENTRY_ID), arrivalRow);
  assert.deepEqual(client.queries[0], [
    ["from", TABLE],
    ["select", COLUMNS],
    ["eq", "id", ENTRY_ID],
    ["eq", "user_id", USER_A],
    ["maybeSingle"],
  ]);
});

test("getEntry returns null when the row is missing or belongs to another user", async () => {
  // RLS hides other users' rows, so the database answers with no row and no error.
  const client = fakeClient({ result: { data: null, error: null } });
  assert.equal(await storeWith(client).getEntry(ENTRY_ID), null);
});

test("getEntry returns null for an id that is not a uuid, without querying", async () => {
  const client = fakeClient();
  const store = storeWith(client);
  assert.equal(await store.getEntry("abc"), null);
  assert.equal(await store.getEntry(""), null);
  assert.equal(await store.getEntry(null), null);
  assert.equal(client.queries.length, 0);
});

test("getEntry rejects on a database error", async () => {
  const client = fakeClient({ result: { data: null, error: { message: "Failed to fetch" } } });
  await assert.rejects(storeWith(client).getEntry(ENTRY_ID), DataError);
});

// ── createEntry ────────────────────────────────────────────────────
test("createEntry sends the form fields with the session's user_id and returns the stored row", async () => {
  const client = fakeClient({ result: { data: arrivalRow, error: null } });
  const fields = {
    title: "Arrival",
    release_year: 2016,
    genre: "Sci-Fi",
    watched_on: "2026-10-14",
    rating: 9,
    note: "Thoughtful sci-fi, memorable ending.",
  };
  const saved = await storeWith(client).createEntry({ ...fields, user_id: "someone-else", id: "forged" });
  assert.deepEqual(saved, arrivalRow);
  assert.deepEqual(client.queries[0], [
    ["from", TABLE],
    ["insert", { ...fields, user_id: USER_A }],
    ["select", COLUMNS],
    ["single"],
  ]);
});

test("createEntry rejects when the database refuses the row", async () => {
  const cause = { code: "23514", message: 'new row violates check constraint "movie_entries_rating_check"' };
  const client = fakeClient({ result: { data: null, error: cause } });
  await assert.rejects(storeWith(client).createEntry({ ...arrivalRow, rating: 11 }), (error) => {
    assert.ok(error instanceof DataError);
    assert.equal(error.code, "23514");
    return true;
  });
});

test("createEntry never reports success without a stored row", async () => {
  const client = fakeClient({ result: { data: null, error: null } });
  await assert.rejects(storeWith(client).createEntry(arrivalRow), DataError);
});

// ── updateEntry ────────────────────────────────────────────────────
test("updateEntry changes only form fields of the user's own row and returns it", async () => {
  const updated = { ...arrivalRow, rating: 7 };
  const client = fakeClient({ result: { data: updated, error: null } });
  const saved = await storeWith(client).updateEntry(ENTRY_ID, { rating: 7, user_id: "someone-else", created_at: "x" });
  assert.deepEqual(saved, updated);
  assert.deepEqual(client.queries[0], [
    ["from", TABLE],
    ["update", { rating: 7 }],
    ["eq", "id", ENTRY_ID],
    ["eq", "user_id", USER_A],
    ["select", COLUMNS],
    ["maybeSingle"],
  ]);
});

test("updateEntry rejects when no row changed (missing or another user's entry)", async () => {
  // RLS answers B's update of A's row with zero rows and no error.
  const client = fakeClient({ result: { data: null, error: null } });
  await assert.rejects(storeWith(client).updateEntry(ENTRY_ID, { rating: 1 }), (error) => error instanceof DataError && error.code === "not_found");
});

test("updateEntry rejects a bad id or empty changes without querying", async () => {
  const client = fakeClient();
  const store = storeWith(client);
  await assert.rejects(store.updateEntry("abc", { rating: 5 }), (error) => error.code === "not_found");
  await assert.rejects(store.updateEntry(ENTRY_ID, { user_id: USER_A }), (error) => error.code === "no_changes");
  assert.equal(client.queries.length, 0);
});

test("updateEntry rejects on a database error", async () => {
  const cause = { code: "23514", message: "check constraint" };
  const client = fakeClient({ result: { data: null, error: cause } });
  await assert.rejects(storeWith(client).updateEntry(ENTRY_ID, { rating: 11 }), (error) => error instanceof DataError && error.code === "23514");
});

// ── deleteEntry ────────────────────────────────────────────────────
test("deleteEntry removes the user's own row and resolves with nothing", async () => {
  const client = fakeClient({ result: { data: [{ id: ENTRY_ID }], error: null } });
  assert.equal(await storeWith(client).deleteEntry(ENTRY_ID), undefined);
  assert.deepEqual(client.queries[0], [
    ["from", TABLE],
    ["delete"],
    ["eq", "id", ENTRY_ID],
    ["eq", "user_id", USER_A],
    ["select", "id"],
  ]);
});

test("deleteEntry rejects when nothing was deleted (missing or another user's entry)", async () => {
  const client = fakeClient({ result: { data: [], error: null } });
  await assert.rejects(storeWith(client).deleteEntry(ENTRY_ID), (error) => error instanceof DataError && error.code === "not_found");
});

test("deleteEntry rejects a bad id without querying, and on a database error", async () => {
  const client = fakeClient();
  await assert.rejects(storeWith(client).deleteEntry("abc"), (error) => error.code === "not_found");
  assert.equal(client.queries.length, 0);
  const failing = fakeClient({ result: { data: null, error: { message: "Failed to fetch" } } });
  await assert.rejects(storeWith(failing).deleteEntry(ENTRY_ID), DataError);
});

test("signed out: update and delete reject without querying", async () => {
  const client = fakeClient({ userId: null });
  const store = storeWith(client);
  await assert.rejects(store.updateEntry(ENTRY_ID, { rating: 5 }), (error) => error.code === "not_signed_in");
  await assert.rejects(store.deleteEntry(ENTRY_ID), (error) => error.code === "not_signed_in");
  assert.equal(client.queries.length, 0);
});
