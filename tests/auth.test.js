// Run from the project root with: node --test
// Uses a fake Supabase client and a tiny fake DOM; the real Supabase project is checked by hand (docs/data.md).
import { test } from "node:test";
import assert from "node:assert/strict";
import { authErrorText, initAuthPage, initProtectedPage, requireUser, TEXT, HOME_PAGE, SIGN_IN_PAGE } from "../js/auth.js";
import { NotConfiguredError, isConfigured } from "../js/client.js";

// ── fakes ───────────────────────────────────────────────────────────
function fakeElement(extra = {}) {
  const listeners = {};
  return {
    hidden: true,
    disabled: false,
    textContent: "",
    dataset: {},
    addEventListener(type, fn) {
      (listeners[type] ??= []).push(fn);
    },
    async fire(type, event = {}) {
      for (const fn of listeners[type] ?? []) await fn({ preventDefault() {}, ...event });
    },
    ...extra,
  };
}

function fakeForm(email, password) {
  const fieldset = fakeElement();
  const states = [];
  const form = fakeElement({
    fieldset,
    states,
    elements: { email: { value: email }, password: { value: password } },
    querySelector: (selector) => (selector === "fieldset" ? fieldset : null),
  });
  return form;
}

function fakeDoc({ signin = fakeForm("", ""), signup = fakeForm("", "") } = {}) {
  const els = {
    "auth-message": fakeElement(),
    "signin-form": signin,
    "signup-form": signup,
    "nav-user-email": fakeElement(),
    "sign-out": fakeElement(),
  };
  const tabs = [fakeElement(), fakeElement()];
  const events = [];
  return {
    els,
    tabs,
    events,
    body: { dataset: {} },
    dispatchEvent(event) {
      events.push(event.type);
      return true;
    },
    getElementById: (id) => els[id] ?? null,
    querySelectorAll: (selector) => (selector === '[data-bs-toggle="pill"]' ? tabs : []),
  };
}

function fakeClient({ session = null, signIn = {}, signUp = {}, signOutError = null } = {}) {
  const calls = [];
  let authListener = null;
  const client = {
    calls,
    emit: (event, current) => authListener?.(event, current),
    auth: {
      async getSession() {
        return { data: { session }, error: null };
      },
      async getUser() {
        return session ? { data: { user: session.user }, error: null } : { data: { user: null }, error: null };
      },
      async signInWithPassword(credentials) {
        calls.push(["signIn", credentials]);
        return { data: {}, error: null, ...signIn };
      },
      async signUp(params) {
        calls.push(["signUp", params]);
        return { data: {}, error: null, ...signUp };
      },
      async signOut(options) {
        calls.push(["signOut", options]);
        return { error: options ? null : signOutError };
      },
      onAuthStateChange(fn) {
        authListener = fn;
        return { data: { subscription: { unsubscribe() {} } } };
      },
    },
  };
  return client;
}

const signedIn = { user: { id: "user-a", email: "a@example.test" } };
const notConfigured = async () => {
  throw new NotConfiguredError();
};

// ── error messages (docs/ui.md table) ──────────────────────────────
test("auth errors map to the agreed messages", () => {
  assert.equal(authErrorText({ code: "invalid_credentials", message: "Invalid login credentials" }), TEXT.wrongCredentials);
  assert.equal(authErrorText({ message: "Invalid login credentials" }), TEXT.wrongCredentials);
  assert.equal(authErrorText({ code: "user_already_exists" }), TEXT.accountExists);
  assert.equal(authErrorText({ message: "User already registered" }), TEXT.accountExists);
  assert.equal(authErrorText({ code: "email_not_confirmed" }), TEXT.notConfirmed);
  assert.equal(authErrorText({ code: "weak_password" }), TEXT.weakPassword);
  assert.equal(authErrorText({ code: "over_request_rate_limit", status: 429 }), TEXT.tooManyAttempts);
  assert.equal(authErrorText({ code: "over_email_send_rate_limit", status: 429 }), TEXT.emailLimit);
  assert.equal(authErrorText({ code: "email_address_not_authorized", status: 400 }), TEXT.emailNotAllowed);
  assert.equal(authErrorText({ code: "email_address_invalid", status: 400 }), TEXT.emailInvalid);
  assert.equal(authErrorText({ name: "AuthRetryableFetchError", message: "Failed to fetch", status: 0 }), TEXT.offline);
  assert.equal(authErrorText(new TypeError("Failed to fetch")), TEXT.offline);
  assert.equal(authErrorText(new NotConfiguredError()), TEXT.notConnected);
  assert.equal(authErrorText({ message: "something new" }), TEXT.unknown);
});

test("isConfigured needs an https URL and a key", () => {
  assert.equal(isConfigured("", ""), false);
  assert.equal(isConfigured("https://abc.supabase.co", ""), false);
  assert.equal(isConfigured("http://abc.supabase.co", "key"), false);
  assert.equal(isConfigured("https://abc.supabase.co", "sb_publishable_x"), true);
});

// ── index.html ─────────────────────────────────────────────────────
test("sign in success goes to the diary and unlocks the form", async () => {
  const signin = fakeForm("  a@example.test ", "secret1");
  const doc = fakeDoc({ signin });
  const client = fakeClient();
  const visited = [];
  await initAuthPage(doc, { getClient: async () => client, navigate: (p) => visited.push(p) });

  await signin.fire("submit");
  assert.deepEqual(client.calls[0], ["signIn", { email: "a@example.test", password: "secret1" }]);
  assert.deepEqual(visited, [HOME_PAGE]);
  assert.equal(signin.fieldset.disabled, false);
  assert.equal(doc.els["auth-message"].hidden, true);
});

test("wrong password shows a readable error and stays on the page", async () => {
  const signin = fakeForm("a@example.test", "wrong");
  const doc = fakeDoc({ signin });
  const client = fakeClient({ signIn: { error: { code: "invalid_credentials", message: "Invalid login credentials", status: 400 } } });
  const visited = [];
  await initAuthPage(doc, { getClient: async () => client, navigate: (p) => visited.push(p) });

  await signin.fire("submit");
  const message = doc.els["auth-message"];
  assert.deepEqual(visited, []);
  assert.equal(message.hidden, false);
  assert.equal(message.dataset.tone, "error");
  assert.equal(message.textContent, TEXT.wrongCredentials);
  assert.equal(signin.fieldset.disabled, false);
});

test("fieldset is disabled while the request runs", async () => {
  const signin = fakeForm("a@example.test", "secret1");
  const doc = fakeDoc({ signin });
  let duringCall;
  const client = fakeClient();
  client.auth.signInWithPassword = async () => {
    duringCall = signin.fieldset.disabled;
    return { data: {}, error: null };
  };
  await initAuthPage(doc, { getClient: async () => client, navigate: () => {} });
  await signin.fire("submit");
  assert.equal(duringCall, true);
  assert.equal(signin.fieldset.disabled, false);
});

test("sign up with email confirmation shows the confirm message", async () => {
  const signup = fakeForm("new@example.test", "secret1");
  const doc = fakeDoc({ signup });
  const client = fakeClient({ signUp: { data: { user: { id: "u", identities: [{ id: "i" }] }, session: null } } });
  const visited = [];
  await initAuthPage(doc, { getClient: async () => client, navigate: (p) => visited.push(p), redirectUrl: "http://localhost:5500/index.html" });

  await signup.fire("submit");
  assert.deepEqual(client.calls[0][1].options, { emailRedirectTo: "http://localhost:5500/index.html" });
  assert.deepEqual(visited, []);
  assert.equal(doc.els["auth-message"].textContent, TEXT.confirmEmail);
  assert.equal(doc.els["auth-message"].dataset.tone, "success");
  assert.equal(signup.elements.password.value, "");
});

test("sign up without email confirmation goes to the diary", async () => {
  const signup = fakeForm("new@example.test", "secret1");
  const doc = fakeDoc({ signup });
  const client = fakeClient({ signUp: { data: { user: { id: "u", identities: [{}] }, session: signedIn } } });
  const visited = [];
  await initAuthPage(doc, { getClient: async () => client, navigate: (p) => visited.push(p) });
  await signup.fire("submit");
  assert.deepEqual(visited, [HOME_PAGE]);
});

test("sign up with an existing email says to sign in instead", async () => {
  // Confirmation on: Supabase returns a user with no identities instead of an error.
  const signup = fakeForm("a@example.test", "secret1");
  const doc = fakeDoc({ signup });
  const client = fakeClient({ signUp: { data: { user: { id: "u", identities: [] }, session: null } } });
  await initAuthPage(doc, { getClient: async () => client, navigate: () => {} });
  await signup.fire("submit");
  assert.equal(doc.els["auth-message"].textContent, TEXT.accountExists);

  // Confirmation off: Supabase returns an error.
  const doc2 = fakeDoc({ signup: fakeForm("a@example.test", "secret1") });
  const client2 = fakeClient({ signUp: { error: { code: "user_already_exists", message: "User already registered" } } });
  await initAuthPage(doc2, { getClient: async () => client2, navigate: () => {} });
  await doc2.els["signup-form"].fire("submit");
  assert.equal(doc2.els["auth-message"].textContent, TEXT.accountExists);
});

test("an existing session skips the sign in page", async () => {
  const visited = [];
  await initAuthPage(fakeDoc(), { getClient: async () => fakeClient({ session: signedIn }), navigate: (p) => visited.push(p) });
  assert.deepEqual(visited, [HOME_PAGE]);
});

test("switching tabs hides the old message", async () => {
  const doc = fakeDoc();
  await initAuthPage(doc, { getClient: async () => fakeClient(), navigate: () => {} });
  doc.els["auth-message"].hidden = false;
  await doc.tabs[1].fire("shown.bs.tab");
  assert.equal(doc.els["auth-message"].hidden, true);
});

test("without js/config.js the forms explain that the database is not connected", async () => {
  const signin = fakeForm("a@example.test", "secret1");
  const doc = fakeDoc({ signin });
  await initAuthPage(doc, { getClient: notConfigured, navigate: () => assert.fail("must not navigate") });
  await signin.fire("submit");
  assert.equal(doc.els["auth-message"].textContent, TEXT.notConnected);
  assert.equal(signin.fieldset.disabled, false);
});

// ── protected pages ────────────────────────────────────────────────
test("protected page without a session goes to sign in", async () => {
  const visited = [];
  const result = await initProtectedPage(fakeDoc(), { getClient: async () => fakeClient(), navigate: (p) => visited.push(p) });
  assert.equal(result, "signed-out");
  assert.deepEqual(visited, [SIGN_IN_PAGE]);
});

test("protected page with a session shows the email", async () => {
  const doc = fakeDoc();
  const visited = [];
  const result = await initProtectedPage(doc, { getClient: async () => fakeClient({ session: signedIn }), navigate: (p) => visited.push(p) });
  assert.equal(result, "signed-in");
  assert.deepEqual(visited, []);
  assert.equal(doc.els["nav-user-email"].textContent, "a@example.test");
});

test("sign out ends the session, clears the flash message and returns to sign in", async () => {
  const doc = fakeDoc();
  const client = fakeClient({ session: signedIn });
  const visited = [];
  const removed = [];
  await initProtectedPage(doc, {
    getClient: async () => client,
    navigate: (p) => visited.push(p),
    storage: { removeItem: (key) => removed.push(key) },
  });
  await doc.els["sign-out"].fire("click");
  assert.deepEqual(client.calls, [["signOut", undefined]]);
  assert.deepEqual(removed, ["sn:flash"]);
  assert.deepEqual(visited, [SIGN_IN_PAGE]);
});

test("sign out while offline still forgets the local session", async () => {
  const doc = fakeDoc();
  const client = fakeClient({ session: signedIn, signOutError: { name: "AuthRetryableFetchError", status: 0 } });
  const visited = [];
  await initProtectedPage(doc, { getClient: async () => client, navigate: (p) => visited.push(p) });
  await doc.els["sign-out"].fire("click");
  assert.deepEqual(client.calls, [["signOut", undefined], ["signOut", { scope: "local" }]]);
  assert.deepEqual(visited, [SIGN_IN_PAGE]);
});

test("signing out in another tab sends this page to sign in", async () => {
  const client = fakeClient({ session: signedIn });
  const visited = [];
  await initProtectedPage(fakeDoc(), { getClient: async () => client, navigate: (p) => visited.push(p) });
  client.emit("TOKEN_REFRESHED", signedIn);
  assert.deepEqual(visited, []);
  client.emit("SIGNED_OUT", null);
  assert.deepEqual(visited, [SIGN_IN_PAGE]);
});

test("a page restored by the back button checks the session again", async () => {
  const client = fakeClient({ session: signedIn });
  const win = fakeElement();
  const visited = [];
  await initProtectedPage(fakeDoc(), { getClient: async () => client, navigate: (p) => visited.push(p), win });
  client.auth.getSession = async () => ({ data: { session: null }, error: null });
  await win.fire("pageshow", { persisted: false });
  assert.deepEqual(visited, []);
  await win.fire("pageshow", { persisted: true });
  assert.deepEqual(visited, [SIGN_IN_PAGE]);
});

test("without js/config.js protected pages stay open in preview mode", async () => {
  const warnings = [];
  const result = await initProtectedPage(fakeDoc(), {
    getClient: notConfigured,
    navigate: () => assert.fail("must not navigate"),
    log: { warn: (text) => warnings.push(text) },
  });
  assert.equal(result, "preview");
  assert.equal(warnings.length, 1);
});

test("if the auth SDK cannot load, protected pages go to sign in", async () => {
  const visited = [];
  const result = await initProtectedPage(fakeDoc(), {
    getClient: async () => {
      throw new TypeError("Failed to fetch dynamically imported module");
    },
    navigate: (p) => visited.push(p),
  });
  assert.equal(result, "signed-out");
  assert.deepEqual(visited, [SIGN_IN_PAGE]);
});

test("requireUser returns the signed-in user or throws", async () => {
  assert.equal((await requireUser(async () => fakeClient({ session: signedIn }))).id, "user-a");
  await assert.rejects(requireUser(async () => fakeClient()), /Not signed in/);
});

// ── session signals for diary.js (docs/ui.md → Oturum sinyalleri) ──
test("a confirmed session sets data-session and sends sn:session-ready", async () => {
  const doc = fakeDoc();
  await initProtectedPage(doc, { getClient: async () => fakeClient({ session: signedIn }), navigate: () => {} });
  assert.equal(doc.body.dataset.session, "ready");
  assert.deepEqual(doc.events, ["sn:session-ready"]);
});

test("no session sends no signal, only the redirect", async () => {
  const doc = fakeDoc();
  await initProtectedPage(doc, { getClient: async () => fakeClient(), navigate: () => {} });
  assert.equal(doc.body.dataset.session, undefined);
  assert.deepEqual(doc.events, []);
});

test("sign out sends sn:signed-out before leaving the page", async () => {
  const doc = fakeDoc();
  const order = [];
  await initProtectedPage(doc, {
    getClient: async () => fakeClient({ session: signedIn }),
    navigate: (p) => order.push(`navigate:${p}`),
  });
  doc.dispatchEvent = (event) => order.push(event.type);
  await doc.els["sign-out"].fire("click");
  assert.deepEqual(order, ["sn:signed-out", `navigate:${SIGN_IN_PAGE}`]);
  assert.equal(doc.body.dataset.session, undefined);
});

test("sign out in another tab also sends sn:signed-out", async () => {
  const doc = fakeDoc();
  const client = fakeClient({ session: signedIn });
  await initProtectedPage(doc, { getClient: async () => client, navigate: () => {} });
  client.emit("SIGNED_OUT", null);
  assert.deepEqual(doc.events, ["sn:session-ready", "sn:signed-out"]);
});

test("preview mode still lets the page modules start", async () => {
  const doc = fakeDoc();
  await initProtectedPage(doc, { getClient: notConfigured, navigate: () => {}, log: { warn() {} } });
  assert.equal(doc.body.dataset.session, "ready");
  assert.deepEqual(doc.events, ["sn:session-ready"]);
});

// ── account switch (day 6): a page drawn for A is never left open for B ──
const signedInB = { user: { id: "user-b", email: "b@example.test" } };

test("back button to a cached page of A while B is signed in rebuilds the page", async () => {
  const doc = fakeDoc();
  const client = fakeClient({ session: signedIn });
  const win = fakeElement();
  let reloads = 0;
  const visited = [];
  await initProtectedPage(doc, { getClient: async () => client, navigate: (p) => visited.push(p), win, reload: () => reloads++ });

  client.auth.getSession = async () => ({ data: { session: signedInB }, error: null });
  await win.fire("pageshow", { persisted: true });
  assert.equal(reloads, 1);
  assert.deepEqual(visited, []);
  assert.deepEqual(doc.events, ["sn:session-ready", "sn:signed-out"]);
});

test("back button with the same user keeps the page", async () => {
  const client = fakeClient({ session: signedIn });
  const win = fakeElement();
  let reloads = 0;
  await initProtectedPage(fakeDoc(), { getClient: async () => client, navigate: () => {}, win, reload: () => reloads++ });
  await win.fire("pageshow", { persisted: true });
  assert.equal(reloads, 0);
});

test("another account signing in from another tab rebuilds this page", async () => {
  const client = fakeClient({ session: signedIn });
  let reloads = 0;
  const visited = [];
  await initProtectedPage(fakeDoc(), { getClient: async () => client, navigate: (p) => visited.push(p), reload: () => reloads++ });
  client.emit("TOKEN_REFRESHED", signedIn);
  assert.equal(reloads, 0);
  client.emit("SIGNED_IN", signedInB);
  assert.equal(reloads, 1);
  assert.deepEqual(visited, []);
});
