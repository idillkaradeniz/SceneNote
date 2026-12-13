// Diary data on Supabase (Cihad · contract in docs/data.md).
// Other modules import these functions through js/data.js.
// Row ownership is enforced by RLS in the database; this module also filters by the
// signed-in user so a query never depends on RLS alone and uses the (user_id, created_at) index.
import { getClient } from "./client.js";

export const TABLE = "movie_entries";
export const COLUMNS = "id, user_id, title, release_year, genre, watched_on, rating, note, created_at";
export const EDITABLE_FIELDS = Object.freeze(["title", "release_year", "genre", "watched_on", "rating", "note"]);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class DataError extends Error {
  constructor(message, { cause, code } = {}) {
    super(message, { cause });
    this.name = "DataError";
    this.code = code ?? cause?.code;
  }
}

// Keeps only the form fields from the contract. user_id, id and created_at are never sent.
// An empty note is stored as null.
export function pickFields(fields = {}) {
  const picked = {};
  for (const key of EDITABLE_FIELDS) {
    if (key in fields) picked[key] = fields[key];
  }
  if ("note" in picked && (picked.note == null || String(picked.note).trim() === "")) picked.note = null;
  return picked;
}

export function createEntriesStore({ getClient: loadClient = getClient } = {}) {
  // Returns the client and the signed-in user's id, or throws when nobody is signed in.
  async function session() {
    const client = await loadClient();
    const { data, error } = await client.auth.getSession();
    const userId = data?.session?.user?.id;
    if (error || !userId) throw new DataError("Not signed in.", { cause: error, code: "not_signed_in" });
    return { client, userId };
  }

  return {
    // The signed-in user's entries, newest first.
    async listEntries() {
      const { client, userId } = await session();
      const { data, error } = await client
        .from(TABLE)
        .select(COLUMNS)
        .eq("user_id", userId)
        .order("created_at", { ascending: false });
      if (error) throw new DataError("Diary entries could not be loaded.", { cause: error });
      return data ?? [];
    },

    // One entry, or null when it does not exist or belongs to someone else.
    async getEntry(id) {
      if (typeof id !== "string" || !UUID.test(id)) return null;
      const { client, userId } = await session();
      const { data, error } = await client
        .from(TABLE)
        .select(COLUMNS)
        .eq("id", id)
        .eq("user_id", userId)
        .maybeSingle();
      if (error) throw new DataError("Diary entry could not be loaded.", { cause: error });
      return data ?? null;
    },

    // Saves a new entry for the signed-in user and returns the row the database stored.
    async createEntry(fields) {
      const { client, userId } = await session();
      const { data, error } = await client
        .from(TABLE)
        .insert({ ...pickFields(fields), user_id: userId })
        .select(COLUMNS)
        .single();
      if (error) throw new DataError("Diary entry was not saved.", { cause: error });
      if (!data) throw new DataError("Diary entry was not saved.");
      return data;
    },

    // Changes the form fields of one of the signed-in user's entries and returns the updated row.
    // Rejects when the entry does not exist or belongs to someone else: RLS turns that into
    // "0 rows changed", which must never look like a successful save.
    async updateEntry(id, fields) {
      if (typeof id !== "string" || !UUID.test(id)) throw notFound();
      const changes = pickFields(fields);
      if (Object.keys(changes).length === 0) throw new DataError("Nothing to update.", { code: "no_changes" });
      const { client, userId } = await session();
      const { data, error } = await client
        .from(TABLE)
        .update(changes)
        .eq("id", id)
        .eq("user_id", userId)
        .select(COLUMNS)
        .maybeSingle();
      if (error) throw new DataError("Diary entry was not saved.", { cause: error });
      if (!data) throw notFound();
      return data;
    },

    // Deletes one of the signed-in user's entries. Rejects when nothing was deleted.
    async deleteEntry(id) {
      if (typeof id !== "string" || !UUID.test(id)) throw notFound();
      const { client, userId } = await session();
      const { data, error } = await client
        .from(TABLE)
        .delete()
        .eq("id", id)
        .eq("user_id", userId)
        .select("id");
      if (error) throw new DataError("Diary entry was not deleted.", { cause: error });
      if (!Array.isArray(data) || data.length === 0) throw notFound();
    },
  };
}

function notFound() {
  return new DataError("This entry is not in your diary.", { code: "not_found" });
}

const store = createEntriesStore();

export const { listEntries, getEntry, createEntry, updateEntry, deleteEntry } = store;
