// Sign up, sign in, sign out and protected pages (Cihad · docs/data.md, selectors in docs/ui.md).
// Loaded on every page with <script type="module" src="js/auth.js">.
import { getClient, NotConfiguredError } from "./client.js";

export const SIGN_IN_PAGE = "index.html";
export const HOME_PAGE = "diary.html";

export const TEXT = Object.freeze({
  wrongCredentials: "Email or password is incorrect. Check both and try again.",
  accountExists: "This email already has an account. Sign in instead.",
  offline: "Couldn't reach SceneNote. Check your connection and try again.",
  confirmEmail: "Account created. Confirm it from your email, then sign in.",
  notConfirmed: "Confirm your account from your email, then sign in.",
  weakPassword: "Choose a stronger password with at least 6 characters.",
  tooManyAttempts: "Too many attempts. Wait a minute and try again.",
  emailLimit: "The hourly limit for confirmation emails is reached. Try again in an hour.",
  emailNotAllowed: "SceneNote can't send a confirmation email to this address. Ask the project team to add it.",
  emailInvalid: "This email address can't be used. Enter a different one.",
  notConnected: "SceneNote isn't connected to its database yet. Add the Supabase settings in js/config.js.",
  unknown: "That didn't work. Try again in a moment.",
});

// Maps a Supabase Auth error (or a thrown network/config error) to a message from docs/ui.md.
export function authErrorText(error) {
  if (!error) return TEXT.unknown;
  if (error instanceof NotConfiguredError || error.name === "NotConfiguredError") return TEXT.notConnected;

  const code = error.code ?? "";
  const message = String(error.message ?? "").toLowerCase();

  if (code === "invalid_credentials" || message.includes("invalid login credentials")) return TEXT.wrongCredentials;
  if (code === "user_already_exists" || code === "email_exists" || message.includes("already registered")) return TEXT.accountExists;
  if (code === "email_not_confirmed" || message.includes("email not confirmed")) return TEXT.notConfirmed;
  if (code === "weak_password" || message.includes("password should be")) return TEXT.weakPassword;
  // Supabase's built-in email service: 2 emails an hour, only to members of the Supabase organization.
  if (code === "over_email_send_rate_limit") return TEXT.emailLimit;
  if (code === "email_address_not_authorized") return TEXT.emailNotAllowed;
  if (code === "email_address_invalid") return TEXT.emailInvalid;
  if (code.startsWith("over_") || error.status === 429) return TEXT.tooManyAttempts;
  if (
    error.name === "AuthRetryableFetchError" ||
    error instanceof TypeError ||
    error.status === 0 ||
    message.includes("failed to fetch") ||
    message.includes("networkerror")
  ) {
    return TEXT.offline;
  }
  return TEXT.unknown;
}

function showMessage(element, text, tone) {
  if (!element) return;
  element.textContent = text;
  element.dataset.tone = tone;
  element.hidden = false;
}

function readCredentials(form) {
  return {
    email: String(form.elements.email.value).trim(),
    password: String(form.elements.password.value),
  };
}

// Disables the form's fieldset while `work` runs (docs/ui.md: the button shows its busy text).
async function whileBusy(form, work) {
  const fieldset = form.querySelector("fieldset");
  if (fieldset) fieldset.disabled = true;
  try {
    return await work();
  } finally {
    if (fieldset) fieldset.disabled = false;
  }
}

// index.html · Sign in / Create account
export async function initAuthPage(doc, { getClient: loadClient = getClient, navigate, redirectUrl } = {}) {
  const message = doc.getElementById("auth-message");
  const signinForm = doc.getElementById("signin-form");
  const signupForm = doc.getElementById("signup-form");

  doc.querySelectorAll('[data-bs-toggle="pill"]').forEach((tab) =>
    tab.addEventListener("shown.bs.tab", () => {
      if (message) message.hidden = true;
    }),
  );

  signinForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (message) message.hidden = true;
    await whileBusy(signinForm, async () => {
      try {
        const client = await loadClient();
        const { error } = await client.auth.signInWithPassword(readCredentials(signinForm));
        if (error) return showMessage(message, authErrorText(error), "error");
        navigate(HOME_PAGE);
      } catch (error) {
        showMessage(message, authErrorText(error), "error");
      }
    });
  });

  signupForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (message) message.hidden = true;
    await whileBusy(signupForm, async () => {
      try {
        const client = await loadClient();
        const { data, error } = await client.auth.signUp({
          ...readCredentials(signupForm),
          options: redirectUrl ? { emailRedirectTo: redirectUrl } : undefined,
        });
        if (error) return showMessage(message, authErrorText(error), "error");
        // With email confirmation on, Supabase hides existing accounts by returning a user with no identities.
        if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          return showMessage(message, TEXT.accountExists, "error");
        }
        if (data?.session) return navigate(HOME_PAGE);
        signupForm.elements.password.value = "";
        showMessage(message, TEXT.confirmEmail, "success");
      } catch (error) {
        showMessage(message, authErrorText(error), "error");
      }
    });
  });

  // Already signed in (or just back from the confirmation link): go straight to the diary.
  try {
    const client = await loadClient();
    const { data } = await client.auth.getSession();
    if (data?.session) navigate(HOME_PAGE);
  } catch {
    // Not configured or offline: the forms stay usable and explain the problem on submit.
  }
}

// Session signals for the other page modules (docs/ui.md → Oturum sinyalleri).
// The attribute is set first so a module that starts listening late still sees it.
export function signalSessionReady(doc) {
  if (doc.body) doc.body.dataset.session = "ready";
  doc.dispatchEvent?.(new Event("sn:session-ready"));
}

export function signalSignedOut(doc) {
  if (doc.body) delete doc.body.dataset.session;
  doc.dispatchEvent?.(new Event("sn:signed-out"));
}

// diary.html, movie.html, recommendations.html (body[data-auth="required"])
// Resolves to "signed-in", "signed-out" (redirected) or "preview" (js/config.js is empty).
export async function initProtectedPage(
  doc,
  { getClient: loadClient = getClient, navigate, win, storage, log = console, reload = () => win?.location.reload() } = {},
) {
  let client;
  try {
    client = await loadClient();
  } catch (error) {
    if (error instanceof NotConfiguredError || error?.name === "NotConfiguredError") {
      log.warn("SceneNote preview mode: Supabase is not configured in js/config.js, so this page is not protected.");
      // Let the page modules start; their data calls then fail with "not configured" instead of waiting forever.
      signalSessionReady(doc);
      return "preview";
    }
    // The auth SDK could not load, so the session cannot be checked: send the user to sign in.
    navigate(SIGN_IN_PAGE);
    return "signed-out";
  }

  const { data } = await client.auth.getSession();
  const session = data?.session;
  if (!session) {
    navigate(SIGN_IN_PAGE);
    return "signed-out";
  }

  // The page was drawn for this user. If another account takes over this browser
  // (other tab, or back button after a switch), the page must be built again for the new user.
  const userId = session.user?.id;
  const rebuildForNewUser = () => {
    signalSignedOut(doc);
    reload();
  };

  const email = doc.getElementById("nav-user-email");
  if (email) email.textContent = session.user?.email ?? "";

  const signOut = doc.getElementById("sign-out");
  signOut?.addEventListener("click", async () => {
    signOut.disabled = true;
    try {
      const { error } = await client.auth.signOut();
      // Offline: still forget the session in this browser.
      if (error) await client.auth.signOut({ scope: "local" });
    } catch {
      await client.auth.signOut({ scope: "local" }).catch(() => {});
    }
    storage?.removeItem("sn:flash");
    signalSignedOut(doc);
    navigate(SIGN_IN_PAGE);
  });

  // Signed out in another tab, or the session expired.
  client.auth.onAuthStateChange((event, current) => {
    if (event === "SIGNED_OUT" || !current) {
      signalSignedOut(doc);
      navigate(SIGN_IN_PAGE);
    } else if (current.user?.id !== userId) {
      rebuildForNewUser();
    }
  });

  // Back button after sign out may show this page from the browser cache: check again.
  win?.addEventListener("pageshow", async (event) => {
    if (!event.persisted) return;
    const { data: again } = await client.auth.getSession();
    if (!again?.session) navigate(SIGN_IN_PAGE);
    else if (again.session.user?.id !== userId) rebuildForNewUser();
  });

  signalSessionReady(doc);
  return "signed-in";
}

// The signed-in user, for js/entries.js. Throws when nobody is signed in.
export async function requireUser(loadClient = getClient) {
  const client = await loadClient();
  const { data, error } = await client.auth.getUser();
  if (error || !data?.user) throw error ?? new Error("Not signed in.");
  return data.user;
}

if (typeof document !== "undefined" && document.body) {
  // replace(): the back button must not return to a page the user may no longer open.
  const navigate = (path) => window.location.replace(path);
  if (document.body.dataset.page === "auth") {
    initAuthPage(document, { navigate, redirectUrl: new URL(SIGN_IN_PAGE, window.location.href).href });
  } else if (document.body.dataset.auth === "required") {
    initProtectedPage(document, { navigate, win: window, storage: window.sessionStorage });
  }
}
