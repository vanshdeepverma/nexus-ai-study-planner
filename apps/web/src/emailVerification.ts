import { createClient, type Session } from "@supabase/supabase-js";

const { VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: key } = import.meta.env;

// Verification must never replace a browser's login or borrow a session from
// another tab. Keep the short-lived session in this client alone.
function isolatedAuth(readLink = false) {
  return createClient(url, key, {
    auth: {
      storageKey: "nexus-verification-" + crypto.randomUUID(),
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: readLink,
    },
  }).auth;
}

const mismatch = "The account could not be verified. Please start again.";
const normalize = (email?: string) => email?.trim().toLowerCase();
async function finish(auth: ReturnType<typeof isolatedAuth>) {
  // Never revoke the learner's sessions on other devices.
  await auth.signOut({ scope: "local" }).catch(() => {});
}

function passwordForm(auth: ReturnType<typeof isolatedAuth>, session: Session) {
  const {
    access_token,
    user: { id, email },
  } = session;
  let used = false;
  return {
    id,
    email,
    async save(password: string) {
      if (used) throw Error(mismatch);
      const { data } = await auth.getSession();
      if (data.session?.access_token !== access_token) throw Error(mismatch);
      const { data: current, error } = await auth.getUser(access_token);
      if (
        error ||
        current.user?.id !== id ||
        !email ||
        normalize(current.user.email) !== normalize(email)
      )
        throw Error(mismatch);
      const updated = await auth.updateUser({ password });
      if (updated.error) throw updated.error;
      used = true;
      if (updated.data.user?.id !== id) throw Error(mismatch);
      await finish(auth);
    },
  };
}
export type PasswordForm = ReturnType<typeof passwordForm>;

export async function verifyEmailCode(
  email: string,
  token: string,
  recovery: boolean,
  expectedUserId?: string,
) {
  const auth = isolatedAuth();
  const { data, error } = await auth.verifyOtp({
    email,
    token,
    type: recovery ? "recovery" : "email",
  });
  if (error) throw error;
  const { session, user } = data;
  if (
    !session ||
    !user ||
    session.user.id !== user.id ||
    (expectedUserId && user.id !== expectedUserId) ||
    normalize(user.email) !== normalize(email) ||
    normalize(session.user.email) !== normalize(email)
  ) {
    if (session) await finish(auth);
    throw Error(mismatch);
  }
  if (recovery) return passwordForm(auth, session);
  await finish(auth);
}

// Links already in flight can still be redeemed. A stored session is never
// sufficient to display the reset form, even if the user has logged in before.
async function readLegacyLink() {
  if (
    !url ||
    !key ||
    typeof window === "undefined" ||
    location.pathname !== "/reset"
  )
    return;
  const params = new URLSearchParams(location.hash.slice(1));
  const token = params.get("access_token");
  if (params.get("type") !== "recovery" || !token || params.has("error"))
    return;
  const auth = isolatedAuth(true);
  if ((await auth.initialize()).error) return;
  const { data } = await auth.getSession();
  if (data.session?.access_token === token && data.session.user.email)
    return passwordForm(auth, data.session);
}
export const legacyRecovery = readLegacyLink().catch(() => undefined);
