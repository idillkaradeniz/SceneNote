// Single switch point for diary data used by form.js, recommendations.js and diary-actions.js.
//
// Every function forwards to the function with the same name in js/entries.js (Supabase, Cihad),
// so this file reads and writes the same data as diary.js.
// A function that entries.js does not export yet (updateEntry and deleteEntry until day 5)
// rejects with a clear error instead of writing anywhere else. It starts working as soon as
// entries.js exports it; no change is needed here.
//
// js/entries-mock.js keeps the same contract in localStorage and is used by the tests.

import * as entries from "./entries.js";

export class NotAvailableError extends Error {
  constructor(name) {
    super(`${name}() is not available yet: js/entries.js does not export it.`);
    this.name = "NotAvailableError";
  }
}

function forward(name) {
  return async (...args) => {
    const fn = entries[name];
    if (typeof fn !== "function") throw new NotAvailableError(name);
    return fn(...args);
  };
}

export const listEntries = forward("listEntries");
export const getEntry = forward("getEntry");
export const createEntry = forward("createEntry");
export const updateEntry = forward("updateEntry");
export const deleteEntry = forward("deleteEntry");
