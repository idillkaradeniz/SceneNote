// Run from the project root with: node --test
import { test } from "node:test";
import assert from "node:assert/strict";
import * as data from "../js/data.js";
import * as entries from "../js/entries.js";

const NAMES = ["listEntries", "getEntry", "createEntry", "updateEntry", "deleteEntry"];

test("data.js exports the five contract functions", () => {
  for (const name of NAMES) assert.equal(typeof data[name], "function", name);
});

test("getEntry is answered by entries.js", async () => {
  // entries.js returns null for an id that is not a UUID, without contacting Supabase.
  assert.equal(await data.getEntry("sample-arrival"), null);
});

test("a function entries.js does not export yet rejects instead of writing elsewhere", async () => {
  for (const name of NAMES) {
    if (typeof entries[name] === "function") continue;
    await assert.rejects(data[name]("00000000-0000-0000-0000-000000000000", {}), {
      name: "NotAvailableError",
      message: `${name}() is not available yet: js/entries.js does not export it.`,
    });
  }
});
