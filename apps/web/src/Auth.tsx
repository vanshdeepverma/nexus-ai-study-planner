import { useEffect, useRef, useState, lazy, Suspense } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { Session } from "@supabase/supabase-js";
import { client, db, message, availableProviders } from "./db";
import {
  legacyRecovery,
  verifyEmailCode,
  type PasswordForm,
} from "./emailVerification";
import { forgetLogin, invalidateLogin, watchLogin } from "./tabSession";
import { siGoogle, siApple, siGithub } from "simple-icons";
import { Eye, EyeOff, LogIn, UserPlus, MailCheck } from "lucide-react";
import type { SocialProvider } from "./db";
const icons = { google: siGoogle, apple: siApple, github: siGithub };
import { Brand } from "./Landing";
import { Button } from "./components/ui/button";
const Workspace = lazy(() => import("./Workspace"));
const titles: Record<string, string> = {
  "/login": "Welcome back",
  "/signup": "Create your account",
  "/forgot": "Reset your password",
  "/reset": "Choose a new password",
};
export default function Auth() {
  const { pathname: path, state, hash, search } = useLocation(),
    cache = useQueryClient();
  const [session, set] = useState<Session | null | undefined>(
    client ? undefined : null,
  );
  const expectedEmail = useRef("");
  const [verified, setVerified] = useState<Session>();
  const [identityError, setIdentityError] = useState(false);
  const [recovery, setRecovery] = useState<PasswordForm>();
  const [complete, setComplete] = useState("");
  const reset = path === "/reset" || !!recovery,
    signup = path === "/signup",
    forgot = path === "/forgot" && !reset;
  const [notice, tell] = useState(() => {
    const failed = [
      new URLSearchParams(hash.slice(1)),
      new URLSearchParams(search),
    ].some(
      (params) =>
        params.has("error") ||
        params.has("error_code") ||
        params.has("error_description"),
    );
    if (
      state?.oauthFailed ||
      [hash.slice(1), search].some(
        (raw) =>
          new URLSearchParams(raw).get("error_code") === "provider_disabled",
      )
    )
      return "This provider is unavailable. Try signing in with email.";
    if (path === "/reset" && failed)
      return "This reset link could not be used. Request a fresh code.";
    if (
      state?.incompleteSignIn ||
      [hash.slice(1), search].some((raw) => {
        const params = new URLSearchParams(raw);
        return (
          params.get("error") === "access_denied" &&
          (!params.has("error_code") ||
            params.get("error_code") === "provider_error")
        );
      })
    )
      return "Sign-in was interrupted. Try again or log in with your password.";
    return failed || state?.linkFailed
      ? "This link may have expired or already been used. If you confirmed your email, log in below. Otherwise, open the newest email in your browser."
      : "";
  });
  const social = useQuery({
    queryKey: ["sign-in-options"],
    queryFn: availableProviders,
    enabled: path === "/login" || path === "/signup",
    retry: false,
    staleTime: 30000,
  });
  const [pending, setPending] = useState(""),
    [canResend, allowResend] = useState(false),
    [errorText, setError] = useState(""),
    [show, reveal] = useState(false);
  const [busy, wait] = useState(false);
  useEffect(() => {
    if (!reset) return;
    function onNewLink() {
      // Browsers keep the same document when only the fragment changes.
      // Initialize Supabase again for a second link, ignoring SDK cleanup.
      if (location.pathname === "/reset" && location.hash) location.reload();
    }
    window.addEventListener("hashchange", onNewLink);
    return () => window.removeEventListener("hashchange", onNewLink);
  }, [reset]);
  useEffect(() => {
    if (path === "/reset") void legacyRecovery.then(setRecovery);
    const sub = client?.auth.onAuthStateChange((_, s) => {
      set(s);
      if (!s) {
        setVerified(undefined);
        cache.clear();
      }
    });
    return () => sub?.data.subscription.unsubscribe();
  }, [cache, path]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [path]);
  // A restored session is a hint. Verify the token with Auth before using
  // any profile fields, photos or cached workspace data.
  useEffect(() => {
    if (!session || !client) return;
    const auth = client.auth;
    const candidate = session;
    let active = true;
    const fail = () => {
      if (!active) return;
      cache.clear();
      setVerified(undefined);
      forgetLogin();
      setIdentityError(true);
    };
    const stop = watchLogin(session.user.id, () => {
      active = false;
      cache.clear();
      setVerified(undefined);
      set(null);
      location.replace("/login");
    });
    async function verify() {
      const { data, error } = await auth.getUser(candidate.access_token);
      const current = await auth.getSession();
      if (!active) return;
      if (
        error ||
        !data.user ||
        data.user.id !== candidate.user.id ||
        data.user.email !== candidate.user.email ||
        (expectedEmail.current &&
          data.user.email?.toLowerCase() !== expectedEmail.current) ||
        current.data.session?.user.id !== candidate.user.id ||
        current.data.session?.access_token !== candidate.access_token
      )
        return fail();
      setVerified({ ...candidate, user: data.user });
    }
    void verify().catch(fail);
    return () => {
      active = false;
      stop();
    };
  }, [session, cache]);
  if (identityError)
    return (
      <main className="entry">
        <Brand />
        <section className="account-card">
          <div className="account-form">
            <p role="alert">
              We couldn't verify this account. Sign in again to open your study
              space.
            </p>
            <Button
              onClick={() => {
                forgetLogin();
                cache.clear();
                location.replace("/login");
              }}
            >
              Back to login
            </Button>
          </div>
        </section>
      </main>
    );
  if (
    session &&
    (!verified ||
      verified.user.id !== session.user.id ||
      verified.access_token !== session.access_token)
  )
    return <p className="p-10">Verifying your account…</p>;
  const canReset = !!recovery && (!session || session.user.id === recovery.id);
  if (session === undefined)
    return <p className="p-10">Checking your session…</p>;
  if (session && verified && !reset && !forgot && !pending && !complete)
    return path.startsWith("/app") ? (
      <Suspense fallback={<p>Opening workspace…</p>}>
        <Workspace key={verified.user.id} user={verified.user} />
      </Suspense>
    ) : (
      <Navigate to="/app" replace />
    );
  if (!titles[path])
    return (
      <Navigate
        to="/login"
        replace
        state={{
          linkFailed: Boolean(notice),
          oauthFailed: notice.startsWith("This provider"),
          incompleteSignIn: notice.startsWith("Sign-in was interrupted"),
        }}
      />
    );
  async function submit(input: FormData | SocialProvider) {
    if (busy || (reset && !canReset)) return;
    setError("");
    wait(true);
    tell("");
    try {
      const auth = db().auth,
        redirectTo = location.origin + "/app";
      if (typeof input === "string") {
        const { error } = await auth.signInWithOAuth({
          provider: input,
          options: {
            redirectTo,
            queryParams:
              input === "google" ? { prompt: "select_account" } : undefined,
          },
        });
        if (error) throw error;
        return;
      }
      if (pending) {
        const form = await verifyEmailCode(
          pending,
          String(input.get("code")).trim(),
          forgot,
          session?.user.id,
        );
        if (form) setRecovery(form);
        else setComplete("Email confirmed");
        reveal(false);
        setPending("");
        return;
      }
      const email = String(input.get("email")).trim(),
        password = String(input.get("password"));
      if (signup && password !== input.get("confirm")) {
        setError("Passwords do not match. Re-enter your password.");
        return;
      }
      if (signup) {
        const { data, error } = await auth.signUp({
          email,
          password,
          options: { emailRedirectTo: redirectTo },
        });
        if (error) throw error;
        if (!data.session) setPending(email);
        return;
      }
      if (forgot) {
        const { error } = await auth.resetPasswordForEmail(email, {
          redirectTo: location.origin + "/reset",
        });
        if (error) throw error;
        setPending(email);
        return;
      }
      if (reset && recovery) {
        await recovery.save(password);
        invalidateLogin(recovery.id);
        if (session?.user.id === recovery.id) {
          set(null);
          setVerified(undefined);
        }
        cache.clear();
        setComplete("Password updated");
        setRecovery(undefined);
        return;
      }
      expectedEmail.current = email.toLowerCase();
      const { error } = await auth.signInWithPassword({ email, password });
      if (error) {
        if (
          error.code === "email_not_confirmed" ||
          error.message === "Email not confirmed"
        ) {
          setPending(email);
          allowResend(true);
          return;
        }
        throw error;
      }
    } catch (e) {
      const code = e && typeof e === "object" && "code" in e ? e.code : "";
      setError(
        code === "otp_expired" || code === "otp_disabled"
          ? "This code is incorrect or expired. Check your latest email or request a new code."
          : code === "invalid_credentials" ||
              message(e) === "Invalid login credentials"
            ? "Email or password is incorrect. Try again or use Forgot password?"
            : code === "user_already_exists"
              ? "Try logging in or resetting your password."
              : code === "email_address_not_authorized"
                ? "Email delivery is unavailable for this address. Try Continue with Google."
                : code === "over_email_send_rate_limit"
                  ? "Too many email requests. Check your inbox or try again later."
                  : message(e),
      );
    } finally {
      wait(false);
    }
  }
  if (complete)
    return (
      <main className="entry">
        <Brand />
        <section className="account-card">
          <div className="account-form text-center">
            <MailCheck className="mx-auto text-violet-600" size={36} />
            <h1 className="text-2xl font-bold">{complete}</h1>
            {session ? (
              <Link to="/app/settings">Return to settings</Link>
            ) : (
              <>
                <p>Log in with your email and password to continue.</p>
                <Link to="/login" onClick={() => setComplete("")}>
                  Back to login
                </Link>
              </>
            )}
          </div>
        </section>
      </main>
    );
  const standard = !reset && !forgot;
  const providers = standard && !!social.data?.length && (
    <div className="provider-list">
      {social.data.map((id) => (
        <Button
          key={id}
          type="button"
          secondary
          disabled={busy}
          onClick={() => submit(id)}
        >
          <svg
            aria-hidden
            width="19"
            height="19"
            viewBox="0 0 24 24"
            fill="currentColor"
          >
            <path d={icons[id].path} />
          </svg>
          Continue with {icons[id].title}
        </Button>
      ))}
    </div>
  );
  return (
    <main className="entry">
      <Brand />
      <section className="account-card">
        <form
          className="account-form"
          onSubmit={(e) => {
            e.preventDefault();
            submit(new FormData(e.currentTarget));
          }}
        >
          <h1 className={standard ? "sr-only" : "text-2xl font-bold"}>
            {reset ? titles["/reset"] : titles[path]}
          </h1>
          {standard && (
            <nav className="account-tabs" aria-label="Account">
              <Link to="/login" aria-current={!signup ? "page" : undefined}>
                <LogIn size={17} />
                Login
              </Link>
              <Link to="/signup" aria-current={signup ? "page" : undefined}>
                <UserPlus size={17} />
                Sign Up
              </Link>
            </nav>
          )}
          {!client && (
            <p role="alert">
              Accounts are unavailable. Supabase is not configured.
            </p>
          )}
          {import.meta.env.VITE_LIMITED_MAIL === "true" &&
            (signup || forgot) && (
              <p className="auth-note">
                {signup
                  ? "Use Google to create your account. Email confirmation is currently limited to project team members."
                  : "Password reset emails are currently limited to project team members. If you signed up with Google, use Google on the login page."}
              </p>
            )}
          {notice && (
            <p className="auth-note" role="status">
              {notice}
            </p>
          )}
          {errorText && <p role="alert">{errorText}</p>}
          {pending ? (
            <div className="grid gap-4 text-center">
              <MailCheck className="mx-auto text-violet-600" size={36} />
              <h2 className="text-xl font-bold">
                {canResend ? "Confirm your email" : "Check your email"}
              </h2>
              <p role="status">
                {forgot
                  ? "If an account exists, look for a reset code at "
                  : canResend
                    ? "Enter the confirmation code sent to "
                    : "For a new account, confirm your email once using the code sent to "}
                <strong>{pending}</strong>.
              </p>
              <p className="text-sm">
                Look for the latest email from NEXUS AI. Check Spam or Junk if
                it’s missing.
              </p>
              <label className="text-left">
                {forgot ? "Reset code" : "Confirmation code"}
                <input
                  name="code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6,10}"
                  minLength={6}
                  maxLength={10}
                  required
                  className="mt-2 text-center text-xl tracking-[0.22em] tabular-nums placeholder:tracking-normal"
                  placeholder="Enter code"
                />
              </label>
              <Button className="account-submit" disabled={busy || !client}>
                {busy
                  ? "Verifying…"
                  : forgot
                    ? "Verify reset code"
                    : "Confirm email"}
              </Button>
              {!forgot && <p>Already confirmed? Log in with your password.</p>}
              {canResend && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    wait(true);
                    setError("");
                    try {
                      const { error } = await db().auth.resend({
                        type: "signup",
                        email: pending,
                        options: { emailRedirectTo: location.origin + "/app" },
                      });
                      if (error) throw error;
                      allowResend(false);
                      tell("Confirmation email requested.");
                    } catch (e) {
                      setError(message(e));
                    } finally {
                      wait(false);
                    }
                  }}
                >
                  Resend confirmation
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setPending("");
                  allowResend(false);
                  tell("");
                  setError("");
                  reveal(false);
                }}
              >
                {standard && !signup
                  ? "Return to login"
                  : session
                    ? "Back to reset request"
                    : "Use another email"}
              </button>
            </div>
          ) : reset && !canReset ? (
            session ? (
              <p>
                To reset the signed-in account’s password,{" "}
                <Link to="/forgot">request a new code</Link>.
              </p>
            ) : (
              <p>
                Use the code in your recovery email or{" "}
                <Link to="/forgot">request a new one</Link>.
              </p>
            )
          ) : (
            <>
              {forgot && (
                <p>
                  Enter your account email to receive a password reset code.
                </p>
              )}
              {reset && (
                <p>
                  Choose a new password for <strong>{recovery?.email}</strong>.
                </p>
              )}
              {signup && providers && (
                <>
                  {providers}
                  <div className="divider">OR</div>
                </>
              )}
              {!reset && (
                <label>
                  Email address
                  <input
                    name="email"
                    type="email"
                    defaultValue={forgot ? session?.user.email : undefined}
                    readOnly={forgot && !!session}
                    autoComplete="username"
                    required
                    placeholder="Enter your email address"
                  />
                </label>
              )}
              {!forgot && (
                <>
                  <div>
                    <div className="flex items-center justify-between">
                      <label htmlFor="password">Password</label>
                      {path === "/login" && (
                        <Link to="/forgot">Forgot password?</Link>
                      )}
                    </div>
                    <div className="credential">
                      <input
                        id="password"
                        name="password"
                        type={show ? "text" : "password"}
                        autoComplete={
                          signup || reset ? "new-password" : "current-password"
                        }
                        minLength={signup || reset ? 8 : 1}
                        required
                        placeholder={
                          signup || reset
                            ? "At least 8 characters"
                            : "Enter your password"
                        }
                      />
                      <button
                        type="button"
                        aria-label={show ? "Hide password" : "Show password"}
                        onClick={() => reveal(!show)}
                      >
                        {show ? <EyeOff size={19} /> : <Eye size={19} />}
                      </button>
                    </div>
                  </div>
                  {signup && (
                    <label>
                      Confirm password
                      <input
                        name="confirm"
                        type={show ? "text" : "password"}
                        required
                        autoComplete="new-password"
                        placeholder="Re-enter your password"
                      />
                    </label>
                  )}
                </>
              )}
              <Button className="account-submit" disabled={busy || !client}>
                {busy
                  ? "Please wait…"
                  : signup
                    ? "Create an account"
                    : forgot
                      ? "Send reset code"
                      : reset
                        ? "Save password"
                        : "Log In"}
              </Button>
              {(signup || forgot) && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={(e) => {
                    const field =
                      e.currentTarget.form?.elements.namedItem("email");
                    if (
                      field instanceof HTMLInputElement &&
                      field.reportValidity() &&
                      field.value.trim()
                    ) {
                      setError("");
                      tell("");
                      setPending(field.value.trim());
                    }
                  }}
                >
                  I already have a code
                </button>
              )}
              {!signup && providers && (
                <>
                  <div className="divider">OR</div>
                  {providers}
                </>
              )}
            </>
          )}
        </form>
        <footer>
          {signup
            ? "Already have an account? "
            : standard
              ? "Don’t have an account? "
              : ""}
          {session ? (
            <Link to="/app/settings">Back to settings</Link>
          ) : (
            <Link to={path === "/login" ? "/signup" : "/login"}>
              {path === "/login"
                ? "Sign up"
                : signup
                  ? "Login"
                  : "Back to login"}
            </Link>
          )}
          <div className="mt-3 text-xs">
            <a href="/privacy.html">Privacy Policy</a> ·{" "}
            <a href="/terms.html">Terms of Service</a>
          </div>
        </footer>
      </section>
    </main>
  );
}
