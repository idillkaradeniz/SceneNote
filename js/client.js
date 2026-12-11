// The single Supabase client for the whole app (Cihad · docs/data.md).
// The SDK is loaded lazily so modules that import this file can still be unit-tested in Node.
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js";

const SDK_URL = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

export class NotConfiguredError extends Error {
  constructor() {
    super("Supabase URL and publishable key are missing in js/config.js.");
    this.name = "NotConfiguredError";
  }
}

export function isConfigured(url = SUPABASE_URL, key = SUPABASE_PUBLISHABLE_KEY) {
  return /^https:\/\/\S+$/.test(url.trim()) && key.trim().length > 0;
}

let clientPromise = null;

// Resolves to the shared client. Rejects with NotConfiguredError when js/config.js is empty,
// or with the import error when the SDK cannot be downloaded (a later call tries again).
export function getClient() {
  if (!clientPromise) {
    clientPromise = (async () => {
      if (!isConfigured()) throw new NotConfiguredError();
      const { createClient } = await import(SDK_URL);
      return createClient(SUPABASE_URL.trim(), SUPABASE_PUBLISHABLE_KEY.trim(), {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
      });
    })();
    clientPromise.catch(() => {
      clientPromise = null;
    });
  }
  return clientPromise;
}
