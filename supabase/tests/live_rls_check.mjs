// SceneNote · FR-01/FR-03 ownership check against the live Supabase project (day 8).
// Run from the project root in your own terminal:  node supabase/tests/live_rls_check.mjs
//
// It asks for the emails and passwords of two confirmed test accounts, A and B.
// Nothing you type is saved or printed. The requests go straight to the REST API,
// without the user filter in js/entries.js, so only the database rules are tested.
// The script touches only the rows it creates itself and deletes them at the end.
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { pathToFileURL } from "node:url";

const SAMPLE = { release_year: 2016, genre: "Sci-Fi", watched_on: "2026-12-01", rating: 9, note: "rls-check" };
const TITLE = "SceneNote RLS check";

// a, b: { token, userId }. Returns [{ session, action, expected, observed, ok }].
export async function runChecks({ restUrl, key, a, b }) {
  if (a.userId === b.userId) throw new Error("A and B must be two different accounts.");

  async function call(who, method, query = "", body) {
    const headers = { apikey: key, "Content-Type": "application/json", Prefer: "return=representation" };
    if (who) headers.Authorization = `Bearer ${who.token}`;
    const response = await fetch(`${restUrl}/movie_entries${query}`, { method, headers, body: body && JSON.stringify(body) });
    const data = await response.json().catch(() => null);
    return { ok: response.ok, rows: Array.isArray(data) ? data : [], code: data?.code ?? null, status: response.status };
  }

  const results = [];
  const created = []; // every row this script managed to insert, with the account that owns it
  const describe = (r) => (r.ok ? `${r.rows.length} row(s)` : `refused (${r.code ?? r.status})`);
  const record = (session, action, expected, response, ok) =>
    results.push({ session, action, expected, observed: describe(response), ok });
  const denied = (r) => !r.ok && r.code === "42501";
  const noRows = (r) => r.ok && r.rows.length === 0;
  const oneRow = (r) => r.ok && r.rows.length === 1;

  async function insert(who, owner, title) {
    const response = await call(who, "POST", "", { ...SAMPLE, title, user_id: owner.userId });
    for (const row of response.rows) created.push({ id: row.id, owner });
    return response;
  }

  try {
    const added = await insert(a, a, `${TITLE} A`);
    record("A", "add own entry", "1 row", added, oneRow(added) && added.rows[0].user_id === a.userId);
    if (!oneRow(added)) throw new Error(`A could not add an entry: ${describe(added)}. The other checks need it.`);
    const target = `?id=eq.${added.rows[0].id}`;

    // B must work normally, otherwise its refusals below would prove nothing.
    const own = await insert(b, b, `${TITLE} B`);
    record("B", "add own entry", "1 row", own, oneRow(own));

    let r = await call(null, "GET", target);
    record("signed out", "read A's entry", "refused", r, denied(r));
    r = await insert(null, a, `${TITLE} anon`);
    record("signed out", "add an entry", "refused", r, denied(r));
    r = await call(null, "PATCH", target, { rating: 1 });
    record("signed out", "change A's entry", "refused", r, denied(r));
    r = await call(null, "DELETE", target);
    record("signed out", "delete A's entry", "refused", r, denied(r));

    r = await call(b, "GET", "?select=id,user_id");
    record("B", "list entries", "only B's rows", r, r.ok && r.rows.length > 0 && r.rows.every((row) => row.user_id === b.userId));
    r = await call(b, "GET", target);
    record("B", "read A's entry by id", "0 rows", r, noRows(r));
    r = await call(b, "PATCH", target, { rating: 1 });
    record("B", "change A's entry", "0 rows", r, noRows(r));
    r = await call(b, "DELETE", target);
    record("B", "delete A's entry", "0 rows", r, noRows(r));
    r = await insert(b, a, `${TITLE} planted`);
    record("B", "add an entry in A's name", "refused", r, denied(r));

    r = await call(a, "GET", target);
    record("A", "read own entry after B's attempts", "1 row, rating still 9", r, oneRow(r) && r.rows[0].rating === 9);
    r = await call(a, "PATCH", target, { user_id: b.userId });
    record("A", "give own entry to B", "refused", r, denied(r));
    r = await call(a, "PATCH", target, { rating: 7 });
    record("A", "change own entry", "1 row, rating 7", r, oneRow(r) && r.rows[0].rating === 7);
    r = await call(a, "DELETE", target);
    record("A", "delete own entry", "1 row", r, oneRow(r));
    r = await call(a, "GET", target);
    record("A", "read it after deleting", "0 rows", r, noRows(r));
  } finally {
    for (const { id, owner } of created) {
      const cleanup = await call(owner, "DELETE", `?id=eq.${id}`).catch(() => ({ ok: false }));
      if (!cleanup.ok) console.error(`Cleanup failed: delete the "${TITLE}" entry by hand in the app.`);
    }
  }
  return results;
}

async function signIn(authUrl, key, name, { email, password }) {
  const response = await fetch(`${authUrl}/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: key, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.access_token) {
    throw new Error(`${name} could not sign in (${data.error_code ?? response.status}). Check the email and password.`);
  }
  return { token: data.access_token, userId: data.user.id };
}

async function askAccounts() {
  let muted = false;
  const output = new Writable({
    write(chunk, encoding, done) {
      if (!muted) process.stdout.write(chunk, encoding);
      done();
    },
  });
  const rl = createInterface({ input: process.stdin, output, terminal: true });
  rl.on("SIGINT", () => process.exit(130));
  const accounts = [];
  for (const name of ["A", "B"]) {
    const email = (await rl.question(`${name} email: `)).trim();
    process.stdout.write(`${name} password (hidden): `);
    muted = true;
    const password = await rl.question("");
    muted = false;
    process.stdout.write("\n");
    accounts.push({ email, password });
  }
  rl.close();
  return accounts;
}

async function main() {
  if (!process.stdin.isTTY) throw new Error("Run this in an interactive terminal; it asks for two passwords.");
  const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY: key } = await import("../../js/config.js");
  const authUrl = `${SUPABASE_URL}/auth/v1`;
  const [accountA, accountB] = await askAccounts();
  const a = await signIn(authUrl, key, "A", accountA);
  const b = await signIn(authUrl, key, "B", accountB);
  let results;
  try {
    results = await runChecks({ restUrl: `${SUPABASE_URL}/rest/v1`, key, a, b });
  } finally {
    // Ends only the sessions opened here; the browser stays signed in.
    for (const { token } of [a, b]) {
      await fetch(`${authUrl}/logout?scope=local`, { method: "POST", headers: { apikey: key, Authorization: `Bearer ${token}` } }).catch(() => {});
    }
  }
  console.log("\n| # | Session | Action | Expected | Observed | Result |\n|---|---|---|---|---|---|");
  results.forEach((r, i) => console.log(`| ${i + 1} | ${r.session} | ${r.action} | ${r.expected} | ${r.observed} | ${r.ok ? "Pass" : "FAIL"} |`));
  const failed = results.filter((r) => !r.ok).length;
  console.log(failed ? `\n${failed} of ${results.length} checks FAILED.` : `\nAll ${results.length} checks passed.`);
  process.exitCode = failed ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(`\n${error.message}`);
    process.exitCode = 1;
  });
}
