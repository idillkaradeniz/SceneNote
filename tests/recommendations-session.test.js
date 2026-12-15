// Run from the project root with: node --test
// Day 7: recommendations follow the signed-in account (entries.js + recommendations.js together).
// The fake database holds both accounts' rows and has NO row level security,
// so these tests fail if entries.js ever stops filtering by the session's user.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createEntriesStore } from "../js/entries.js";
import { getRecommendations, describeRecommendations } from "../js/recommendations.js";

const A = "00000000-0000-4000-a000-00000000000a";
const B = "00000000-0000-4000-a000-00000000000b";
const ARRIVAL_ID = "11111111-1111-4111-8111-111111111111";

const row = (id, user_id, title, release_year, genre, rating) => ({
  id, user_id, title, release_year, genre, rating,
  watched_on: "2026-12-01", note: null, created_at: "2026-12-14T19:00:00+00:00",
});

function setup() {
  const rows = [
    row(ARRIVAL_ID, A, "Arrival", 2016, "Sci-Fi", 9),
    row("22222222-2222-4222-8222-222222222222", A, "Whiplash", 2014, "Drama", 7),
    row("33333333-3333-4333-8333-333333333333", B, "Moonlight", 2016, "Drama", 10),
  ];
  let userId = A;

  const client = {
    auth: { getSession: async () => ({ data: { session: { user: { id: userId } } }, error: null }) },
    from() {
      const filters = [];
      let changes = null;
      const run = () => {
        const found = rows.filter((item) => filters.every(([column, value]) => item[column] === value));
        if (changes) found.forEach((item) => Object.assign(item, changes));
        return found.map((item) => ({ ...item }));
      };
      const query = {
        select: () => query,
        order: () => query,
        update: (fields) => { changes = fields; return query; },
        eq: (column, value) => { filters.push([column, value]); return query; },
        maybeSingle: async () => ({ data: run()[0] ?? null, error: null }),
        then: (resolve, reject) => Promise.resolve({ data: run(), error: null }).then(resolve, reject),
      };
      return query;
    },
  };

  const store = createEntriesStore({ getClient: async () => client });
  return {
    store,
    signInAs: (id) => { userId = id; },
    recommend: async () => {
      const result = getRecommendations(await store.listEntries());
      return { ...describeRecommendations(result), genre: result.genre, titles: result.movies.map((movie) => movie.title) };
    },
  };
}

test("A gets Sci-Fi and B gets Drama from the same table", async () => {
  const app = setup();
  const forA = await app.recommend();
  assert.equal(forA.reason, "Because you rated Sci-Fi highly.");
  assert.deepEqual(forA.titles, ["Moon", "Contact", "Gattaca"]);

  app.signInAs(B);
  const forB = await app.recommend();
  assert.equal(forB.reason, "Because you rated Drama highly.");
  assert.equal(forB.titles.length, 3);
  assert.ok(!forB.titles.includes("Moonlight"), "B's own movie is already watched");
  assert.ok(forB.titles.includes("Whiplash"), "A's diary must not hide a movie from B");
});

test("lowering A's rating to 7 gives A the defaults and leaves B on Drama", async () => {
  const app = setup();
  app.signInAs(B);
  const before = await app.recommend();

  app.signInAs(A);
  await app.store.updateEntry(ARRIVAL_ID, { rating: 7 });
  const forA = await app.recommend();
  assert.equal(forA.genre, null);
  assert.equal(forA.heading, "Start with these");
  assert.deepEqual(forA.titles, ["The Shawshank Redemption", "Spirited Away", "The Grand Budapest Hotel"]);

  app.signInAs(B);
  assert.deepEqual(await app.recommend(), before);
});

test("B cannot change A's recommendations by updating A's entry", async () => {
  const app = setup();
  app.signInAs(B);
  await assert.rejects(app.store.updateEntry(ARRIVAL_ID, { rating: 1 }), (error) => error.code === "not_found");

  app.signInAs(A);
  assert.equal((await app.recommend()).genre, "Sci-Fi");
});
