// TEMPORARY stand-in for js/entries.js (Supabase, Cihad) while it is not in the repo.
// Same functions and behaviour as the contract in docs/features.md, but entries are
// kept in this browser's localStorage under "sn:mock-entries" and are not shared.
//
// To test a failed save, run in the browser console:
//   localStorage.setItem("sn:mock-fail", "create")   // or "update", "delete", "list", "get"
// and remove it again with localStorage.removeItem("sn:mock-fail").

const ENTRIES_KEY = "sn:mock-entries";
const FAIL_KEY = "sn:mock-fail";
const MOCK_USER_ID = "mock-user";
const EDITABLE = ["title", "release_year", "genre", "watched_on", "rating", "note"];

function memoryStorage() {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
}

const pick = (fields) => Object.fromEntries(EDITABLE.filter((key) => key in fields).map((key) => [key, fields[key]]));

export function createMockStore({ storage = globalThis.localStorage ?? memoryStorage(), delay = 300 } = {}) {
  const wait = () => new Promise((resolve) => setTimeout(resolve, delay));
  const read = () => JSON.parse(storage.getItem(ENTRIES_KEY) ?? "[]");
  const write = (entries) => storage.setItem(ENTRIES_KEY, JSON.stringify(entries));
  const maybeFail = (operation) => {
    if (storage.getItem(FAIL_KEY) === operation) {
      throw new Error(`Mock ${operation} failed (sn:mock-fail is set).`);
    }
  };

  return {
    async listEntries() {
      await wait();
      maybeFail("list");
      return read().sort((a, b) => b.created_at.localeCompare(a.created_at));
    },

    async getEntry(id) {
      await wait();
      maybeFail("get");
      return read().find((entry) => entry.id === id) ?? null;
    },

    async createEntry(fields) {
      await wait();
      maybeFail("create");
      const entry = {
        id: globalThis.crypto.randomUUID(),
        user_id: MOCK_USER_ID,
        ...pick(fields),
        created_at: new Date().toISOString(),
      };
      write([...read(), entry]);
      return entry;
    },

    async updateEntry(id, fields) {
      await wait();
      maybeFail("update");
      const entries = read();
      const index = entries.findIndex((entry) => entry.id === id);
      if (index === -1) throw new Error(`Entry ${id} not found.`);
      entries[index] = { ...entries[index], ...pick(fields) };
      write(entries);
      return entries[index];
    },

    async deleteEntry(id) {
      await wait();
      maybeFail("delete");
      const entries = read();
      if (!entries.some((entry) => entry.id === id)) throw new Error(`Entry ${id} not found.`);
      write(entries.filter((entry) => entry.id !== id));
    },
  };
}

const store = createMockStore();

export const { listEntries, getEntry, createEntry, updateEntry, deleteEntry } = store;
