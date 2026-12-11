// Single switch point for diary data used by form.js, recommendations.js and diary-actions.js.
// TEMPORARY: uses the localStorage mock until js/entries.js (Supabase) is in the repo.
// When it lands, replace the line below with:
//   export { listEntries, getEntry, createEntry, updateEntry, deleteEntry } from "./entries.js";
export { listEntries, getEntry, createEntry, updateEntry, deleteEntry } from "./entries-mock.js";
