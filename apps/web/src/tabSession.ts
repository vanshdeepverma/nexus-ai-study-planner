import type { Session } from "@supabase/supabase-js";

// Supabase uses storageKey for both persistence and BroadcastChannel. Give
// every document a private channel, but keep its storage stable across reloads
// in this tab (including a redirect back from Google).
const project = import.meta.env.VITE_SUPABASE_URL;
export const channel = "nexus-" + crypto.randomUUID();
const prefix = "nexus:session:" + project;
const epochKey = (id: string) => prefix + ":signed-out:" + id;
const localKey = (key: string) => prefix + key.slice(channel.length);
function epoch(id: string) {
  return localStorage.getItem(epochKey(id)) ?? "";
}
export const tabStorage = {
  getItem(key: string) {
    const raw = sessionStorage.getItem(localKey(key));
    if (!raw || key !== channel) return raw;
    try {
      const saved = JSON.parse(raw);
      if (saved.owner && saved.epoch === epoch(saved.owner)) return saved.value;
    } catch {
      /* Discard incomplete sessions on shared devices. */
    }
    sessionStorage.removeItem(prefix);
    return null;
  },
  setItem(key: string, value: string) {
    if (key !== channel) return sessionStorage.setItem(localKey(key), value);
    const owner = (JSON.parse(value) as Session).user.id;
    sessionStorage.setItem(
      prefix,
      JSON.stringify({ owner, epoch: epoch(owner), value }),
    );
  },
  removeItem(key: string) {
    sessionStorage.removeItem(localKey(key));
  },
};
export function forgetLogin() {
  sessionStorage.removeItem(prefix);
}
// Only an opaque invalidation marker is shared. Never broadcast credentials.
export function invalidateLogin(id: string) {
  localStorage.setItem(epochKey(id), crypto.randomUUID());
  // Drop a matching session in this tab as well as suspended tabs on next read.
  tabStorage.getItem(channel);
}
export function watchLogin(id: string, expired: () => void) {
  function onChange(event: StorageEvent) {
    if (event.key === epochKey(id) || event.key === null) {
      forgetLogin();
      expired();
    }
  }
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}
