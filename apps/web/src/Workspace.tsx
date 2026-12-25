import { domainFor } from "../../../packages/shared/workspace";
import { Dashboard, Academic } from "./Dashboard";
import { analytics } from "../../../packages/shared/analytics";
import { invalidateLogin } from "./tabSession";
import { usePhoto, PhotoEditor } from "./ProfilePhoto";
import {
  recallQueue,
  evidence,
  rewards,
  planSchema,
} from "../../../packages/shared/learning";
import type { User } from "@supabase/supabase-js";
import { useState, lazy, Suspense } from "react";
import { useQuery } from "@tanstack/react-query";
import { NavLink, Link, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutGrid,
  CalendarDays,
  BrainCircuit,
  BookOpen,
  Layers3,
  Settings,
  CircleUserRound,
  LogOut,
  ArrowRight,
  Brain,
  CodeXml,
  GraduationCap,
  UsersRound,
} from "lucide-react";
import { motion } from "framer-motion";
import { db, load, message, type Data } from "./db";
import { general, progress, day } from "../../../packages/shared";
import Preferences from "./Preferences";
import StudyProfile from "./StudyProfile";
import { Brand } from "./Landing";
import { Button } from "./components/ui/button";
const pages = [
  ["", "Dashboard", LayoutGrid],
  ["tutor", "AI Tutor", BrainCircuit],
  ["syllabus", "My Syllabus", GraduationCap],
  ["library", "Library", BookOpen],
  ["planner", "Learning Planner", CalendarDays],
  ["quiz", "Practice & Quizzes", Layers3],
  ["learn", "Learning", Brain],
  ["lab", "Coding Lab", CodeXml],
  ["circles", "Study Circles", UsersRound],
] as const;
const accountPages = [
  ["profile", "Profile", CircleUserRound],
  ["settings", "Settings", Settings],
] as const;
export function Overview({ data, busy, run }: import("./db").Props) {
  const { student, tasks, turns, attempts, records } = data;
  const { today } = progress(tasks);
  const stats = rewards({ tasks, turns, attempts, records });
  const upcoming = records
    .filter((r) => r.kind === "plan")
    .map((r) => planSchema.safeParse(r.payload).data)
    .filter((p) => p && p.exam >= day())
    .sort((a, b) => a!.exam.localeCompare(b!.exam))[0];
  const resume = turns[0];
  const due = recallQueue(evidence(attempts, records), records).filter(
    (x) => x.state.due <= day(),
  );
  const missed = attempts.find(
    (a) =>
      a.score < 5 &&
      due.some((x) => x.item.attempt === a.id && !x.item.correctlyAnswered),
  );
  const pending = tasks.filter((t) => !t.completed_at);
  const summary = analytics(data);
  const activity = summary.activity
    .slice(0, 10)
    .map((a) => [a.date + "T12:00:00", a.title]);
  return (
    <>
      <small>
        {new Date()
          .toLocaleDateString(undefined, {
            weekday: "long",
            month: "long",
            day: "numeric",
          })
          .toUpperCase()}
      </small>
      <h2>Welcome, {student.name.split(" ")[0]}</h2>
      <div className="mb-4 flex flex-wrap gap-4 text-sm">
        <Link className="text-cyan-300" to="/app/learn?tab=xp">
          Level {stats.level} · {stats.xp} XP · {summary.current} day streak →
        </Link>
        {upcoming && (
          <Link
            to={
              "/app/learn?tab=plan&subject=" +
              encodeURIComponent(upcoming.subject)
            }
          >
            {upcoming.subject} exam · {upcoming.exam} →
          </Link>
        )}
      </div>
      <Dashboard {...{ data, busy, run, summary }} compact />
      <div className="study-top">
        <section className="continue">
          <div>
            <small>{resume ? "CONTINUE LEARNING" : "START A LESSON"}</small>
            <h3>
              {!resume
                ? "Ask about any topic"
                : resume.subject === general
                  ? "AI Tutor"
                  : resume.subject}
            </h3>
            <p>
              {resume?.question ??
                "Ask a question or bring a document from your library."}
            </p>
            <Button asChild>
              <Link
                to={
                  resume ? "/app/tutor?thread=" + resume.thread : "/app/tutor"
                }
              >
                {resume ? "Resume lesson" : "Meet your tutor"}
                <ArrowRight size={16} />
              </Link>
            </Button>
          </div>
          <div className="planet" aria-hidden="true">
            <i />
          </div>
        </section>
        <article>
          <small>TODAY</small>
          <div className="my-4">
            <strong className="text-3xl text-cyan-300">{today}</strong>
            <p>
              {today === 1 ? "Task completed today" : "Tasks completed today"}
            </p>
            <p>
              {pending.filter((t) => t.due === day()).length} still due today
            </p>
          </div>
          <Link to="/app/planner">Plan your day →</Link>
        </article>
      </div>
      <div className="study-tabs mt-4">
        <Link to="/app/learn">Topic accuracy</Link>
        <Link to="/app/learn?tab=plan">My roadmap</Link>
        <Link className="activeItem" to="/app/learn?tab=review">
          {due.length} reviews due
        </Link>
      </div>
      {missed && (
        <Link className="retry-card" to={"/app/quiz?review=" + missed.id}>
          <Brain />
          <div>
            <b>Review {missed.subject}</b>
            <p>
              Retry {5 - missed.score} missed{" "}
              {missed.score === 4 ? "question" : "questions"} from your quiz.
            </p>
          </div>
          <ArrowRight className="ml-auto" />
        </Link>
      )}
      <Dashboard {...{ data, busy, run, summary }} />
      <div className="cards mt-6">
        <article>
          <h3>Upcoming tasks</h3>
          {pending.length ? (
            pending.slice(0, 5).map((t) => (
              <Link
                to="/app/planner"
                className="row justify-between"
                key={t.id}
              >
                {t.title}
                <p>
                  {t.due < day() ? "Overdue · " : ""}
                  {t.due}
                </p>
              </Link>
            ))
          ) : (
            <p>No pending tasks.</p>
          )}
        </article>
        <article>
          <h3>Recent activity</h3>
          {activity.length ? (
            activity.map(([time, label], i) => (
              <p key={i} className="row">
                {label.slice(0, 70)} · {new Date(time).toLocaleDateString()}
              </p>
            ))
          ) : (
            <p>Your first session will appear here.</p>
          )}
        </article>
      </div>
    </>
  );
}
export default function Workspace({ user }: { user: User }) {
  const photo = usePhoto(user);
  const q = useQuery({
    queryKey: ["workspace", user.id],
    queryFn: () => load(user.id),
    retry: false,
    gcTime: 0,
  });
  const page = useLocation().pathname.split("/")[2] || "",
    go = useNavigate();
  const [busy, wait] = useState(false),
    [notice, tell] = useState("");
  async function run(fn: () => Promise<unknown>, success = "") {
    wait(true);
    tell("");
    try {
      await fn();
      await q.refetch();
      tell(success);
    } catch (e) {
      tell(message(e));
      if (page === "library" || page === "syllabus" || page === "tutor")
        await q.refetch();
    } finally {
      wait(false);
    }
  }
  const student = q.data?.student;
  const logout = (
    <button
      className="row signout"
      aria-label="Log out"
      title="Log out"
      onClick={async () => {
        const { error } = await db().auth.signOut({ scope: "local" });
        if (error) tell(error.message);
        else invalidateLogin(user.id);
      }}
    >
      <LogOut size={18} /> <span>Log out</span>
    </button>
  );
  if (!q.data || q.error || q.data.ownerId !== user.id)
    return (
      <main className="wrap py-16">
        <Brand />
        <p role={q.error ? "alert" : undefined}>
          {q.error ? message(q.error) : "Loading your study space…"}
        </p>
        {q.error && <Button onClick={() => q.refetch()}>Retry</Button>}
        {logout}
      </main>
    );
  const data = { ...q.data, student } as Data;
  const technical =
    student &&
    ["Computing", "Engineering"].includes(
      domainFor(student.course, data.records, data.subjects),
    );
  const navigation = pages.filter(
    ([path]) => path !== "lab" || technical || page === "lab",
  );
  return (
    <div className="shell">
      <aside>
        <Brand />
        {student &&
          [navigation, accountPages].map((items, i) => (
            <div
              key={i}
              className={i ? "links account-links" : "links study-links"}
            >
              {items.map(([path, name, I]) => (
                <NavLink
                  end
                  key={path}
                  to={"/app" + (path ? "/" + path : "")}
                  onClick={() => tell("")}
                >
                  {path === "profile" && photo.url ? (
                    <img
                      src={photo.url}
                      alt=""
                      referrerPolicy="no-referrer"
                      onError={photo.onError}
                      className="portrait"
                    />
                  ) : (
                    <I size={19} />
                  )}
                  {name}
                </NavLink>
              ))}
            </div>
          ))}
        {logout}
      </aside>
      <motion.main
        key={page}
        className={page ? "module-" + page : "module-dashboard"}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
      >
        {notice && (
          <p className="panel mb-4" role="status">
            {notice}
          </p>
        )}
        {!student || page === "profile" ? (
          <div className="account-page">
            {student ? (
              <>
                <h2>Profile</h2>
                <PhotoEditor
                  photo={photo}
                  name={student.name}
                  email={user.email}
                />
              </>
            ) : (
              <>
                <small>{user.email}</small>
                <h2>Set up your profile</h2>
              </>
            )}
            <StudyProfile
              key={user.id + (student ? "-edit" : "-new")}
              ownerId={user.id}
              student={student}
              busy={busy}
              run={run}
              onCreated={() => go("/app")}
            />
            {student && <Academic {...{ data, run, busy }} />}
          </div>
        ) : page === "settings" ? (
          <Preferences user={user} />
        ) : (
          <Suspense fallback={<p>Loading…</p>}>
            {page === "lab" ? (
              <>
                <div className="study-tabs">
                  <Link to="/app/learn?tab=focus">Weak topics</Link>
                  <Link to="/app/learn?tab=xp">Progress</Link>
                </div>
                <Lab {...{ data, busy, run }} />
              </>
            ) : page === "circles" ? (
              <Circles {...{ data, busy, run }} circlesOnly />
            ) : page === "syllabus" ? (
              <Syllabus {...{ data, run, busy }} />
            ) : page === "learn" ? (
              <Insights {...{ data, run, busy }} />
            ) : page === "tutor" ? (
              <Tutor {...{ data, run, busy }} />
            ) : page === "library" ? (
              <Library {...{ data, run, busy }} />
            ) : page === "quiz" ? (
              <Quiz {...{ data, run, busy }} />
            ) : page === "planner" ? (
              <Planner ownerId={user.id} {...{ data, run, busy }} />
            ) : (
              <>
                {photo.url && (
                  <img
                    className="float-right rounded-full object-cover w-12 h-12"
                    src={photo.url}
                    alt="Profile photo"
                    referrerPolicy="no-referrer"
                    onError={photo.onError}
                  />
                )}
                <Overview {...{ data, busy, run }} />
              </>
            )}
          </Suspense>
        )}
      </motion.main>
    </div>
  );
}
const Lab = lazy(() => import("./Lab"));
const Circles = lazy(() => import("./Achievements"));
const Syllabus = lazy(() => import("./Syllabus"));
const Tutor = lazy(() => import("./Tutor"));
const Library = lazy(() => import("./Library"));
const Quiz = lazy(() => import("./Quiz"));
const Planner = lazy(() => import("./Planner"));

const Insights = lazy(() => import("./Insights"));
