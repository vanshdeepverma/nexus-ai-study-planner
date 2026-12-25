import { useState } from "react";
import {
  CalendarDays,
  KeyRound,
  ShieldCheck,
  ArrowUpRight,
} from "lucide-react";
import type { User } from "@supabase/supabase-js";
import { Link } from "react-router-dom";
import { Button } from "./components/ui/button";

const plannerKey = (id: string) => "nexus:planner-view:" + id;
export function startsWeekly(id: string) {
  try {
    return localStorage.getItem(plannerKey(id)) !== "day";
  } catch {
    return true;
  }
}

export default function Preferences({ user }: { user: User }) {
  const [weekly, setWeekly] = useState(() => startsWeekly(user.id));
  const [status, notify] = useState("");
  const googleOnly =
    user.app_metadata.provider === "google" &&
    !user.app_metadata.providers?.includes("email");
  return (
    <div className="account-page">
      <h2>Settings</h2>
      <div className="panel settings-list">
        <section>
          <CalendarDays aria-hidden />
          <div>
            <h3>Default planner view</h3>
            <p>Choose how your planner opens on this device.</p>
          </div>
          <div
            className="view-choice"
            role="group"
            aria-label="Default planner view"
          >
            {["Day", "Week"].map((label, i) => (
              <button
                key={label}
                aria-pressed={weekly === Boolean(i)}
                onClick={() => {
                  try {
                    localStorage.setItem(
                      plannerKey(user.id),
                      label.toLowerCase(),
                    );
                    setWeekly(Boolean(i));
                    notify("Saved on this device.");
                  } catch {
                    notify("Your browser blocked saving this preference.");
                  }
                }}
              >
                {label}
              </button>
            ))}
          </div>
          {status && <p role="status">{status}</p>}
        </section>
        <section>
          <KeyRound aria-hidden />
          <div>
            <h3>Sign-in & security</h3>
            <p>
              {googleOnly
                ? "You sign in with Google. Manage your password in your Google Account."
                : import.meta.env.VITE_LIMITED_MAIL === "true"
                  ? "Reset emails are currently limited to project team members."
                  : "Receive a code to reset your NEXUS password by email."}
            </p>
          </div>
          {googleOnly ? (
            <Button asChild secondary>
              <a
                href="https://myaccount.google.com/security"
                target="_blank"
                rel="noopener noreferrer"
              >
                Google Account <ArrowUpRight size={16} />
              </a>
            </Button>
          ) : (
            <Button asChild secondary>
              <Link to="/forgot">Reset password</Link>
            </Button>
          )}
        </section>
        <section>
          <ShieldCheck aria-hidden />
          <div>
            <h3>Privacy & terms</h3>
            <div className="flex gap-x-5 gap-y-2 flex-wrap mt-2 text-sm text-violet-300">
              <a href="/privacy.html">Privacy Policy ↗</a>
              <a href="/terms.html">Terms of Service ↗</a>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
