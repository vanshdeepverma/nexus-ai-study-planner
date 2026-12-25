import { z } from "zod";
import { read, revision } from "../../../packages/shared/workspace";
import { saveStudy } from "./db";
import SubjectField from "./SubjectField";
import { startsWeekly } from "./Preferences";
import { Link } from "react-router-dom";
import {
  evidence,
  schedule,
  planSchema,
} from "../../../packages/shared/learning";
import { useState } from "react";
import { Button } from "./components/ui/button";
import { db, result, type Props } from "./db";
import {
  day,
  general,
  offset,
  period,
  type Task,
} from "../../../packages/shared";
import { ChevronLeft, ChevronRight } from "lucide-react";
export default function Planner({
  ownerId,
  data: { tasks, subjects, records, attempts },
  busy,
  run,
}: Props & { ownerId: string }) {
  const [pending, mark] = useState<string>();
  const [weekly, week] = useState(() => startsWeekly(ownerId)),
    [date, select] = useState(day());
  const [month, expand] = useState(false),
    [editing, edit] = useState<Task>();
  const first = date.slice(0, 7) + "-01";
  const days = month
    ? Array.from({ length: 31 }, (_, i) => offset(first, i)).filter(
        (d) => d.slice(0, 7) === date.slice(0, 7),
      )
    : period(date, weekly);
  const revisions = read(records, "revision", revision).sort((a, b) =>
    a.value.date.localeCompare(b.value.date),
  );
  const exams = read(records, "plan", planSchema)
    .map((r) => r.value)
    .filter((p) => p.exam >= day())
    .sort((a, b) => a.exam.localeCompare(b.exam));
  const change = (n: number) =>
    select(
      month
        ? offset(first, n < 0 ? -1 : days.length)
        : offset(date, n * days.length),
    );
  const plans = records
    .flatMap((r) => {
      if (r.kind !== "plan") return [];
      const p = planSchema.safeParse(r.payload).data;
      if (!p) return [];
      return [
        ...p.done.map((s) => ({ ...s, done: true })),
        ...schedule(p, evidence(attempts, records), day(), records).map(
          (s) => ({
            ...s,
            done: false,
          }),
        ),
      ].map((s) => ({ ...s, subject: p.subject, exam: p.exam, slot: p.slot }));
    })
    .sort((a, b) => a.exam.localeCompare(b.exam));
  const overdue = tasks.filter(
    (t) => !t.completed_at && t.due < day() && !days.includes(t.due),
  );
  function row(t: Task) {
    return (
      <div key={t.id}>
        <label className="row">
          <input
            type="checkbox"
            disabled={busy}
            checked={pending === t.id ? !t.completed_at : !!t.completed_at}
            onChange={() => {
              mark(t.id);
              run(() =>
                result(
                  db()
                    .from("tasks")
                    .update({
                      completed_at: t.completed_at
                        ? null
                        : new Date().toISOString(),
                    })
                    .eq("owner_id", ownerId)
                    .eq("id", t.id)
                    .select("id")
                    .single(),
                ),
              ).finally(() => mark(undefined));
            }}
          />
          <span className={t.completed_at ? "line-through text-slate-400" : ""}>
            {t.title}
          </span>
          <p className="ml-auto text-right">
            {t.subject} · {t.due}
          </p>
        </label>
        <div className="flex gap-4 text-sm text-cyan-300">
          <button
            onClick={() => {
              edit(t);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          >
            Edit or reschedule
          </button>
          <button
            disabled={busy}
            onClick={() => {
              if (confirm("Delete this task?"))
                run(async () => {
                  await result(
                    db()
                      .from("tasks")
                      .delete()
                      .eq("id", t.id)
                      .eq("owner_id", ownerId)
                      .select("id")
                      .single(),
                  );
                  edit(undefined);
                }, "Task deleted.");
            }}
          >
            Delete
          </button>
        </div>
      </div>
    );
  }
  return (
    <>
      <small>STUDY PLAN</small>
      <h2>Planner</h2>
      <div className="flex gap-3 flex-wrap mb-5">
        <Link className="text-cyan-300" to="/app/learn?tab=plan">
          Plan or adjust a roadmap →
        </Link>
        {exams.map((p) => (
          <Link
            key={p.subject}
            to={"/app/learn?tab=plan&subject=" + encodeURIComponent(p.subject)}
          >
            {p.subject} · {p.exam}
          </Link>
        ))}
      </div>
      <form
        key={editing?.id || "new"}
        className="panel grid gap-4 lg:grid-cols-2 mb-6"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget,
            fields = new FormData(form),
            due = String(fields.get("due")),
            title = String(fields.get("title")).trim();
          run(async () => {
            if (!title) throw Error("Add a task title.");
            const input = z
              .object({
                title: z.string().min(1).max(200),
                due: z.iso.date(),
                subject: z.string().max(250),
              })
              .parse({
                title,
                due,
                subject: String(fields.get("subject")).trim() || general,
              });
            const table = db().from("tasks");
            await result(
              editing
                ? table
                    .update(input)
                    .eq("id", editing.id)
                    .eq("owner_id", ownerId)
                    .select("id")
                    .single()
                : table.insert({ ...input, owner_id: ownerId }),
            );
            edit(undefined);
            form.reset();
            select(due);
          });
        }}
      >
        <label>
          Task
          <input
            name="title"
            defaultValue={editing?.title}
            placeholder="Review lecture notes"
            required
            maxLength={200}
          />
        </label>
        <SubjectField suggestions={subjects} defaultValue={editing?.subject} />
        <label>
          Due date
          <input
            key={date}
            name="due"
            type="date"
            required
            defaultValue={editing?.due || date}
          />
        </label>
        <Button className="self-end" disabled={busy}>
          {editing ? "Save task" : "Add task"}
        </Button>
        {editing && (
          <button type="button" onClick={() => edit(undefined)}>
            Cancel
          </button>
        )}
      </form>
      <div className="flex gap-2 flex-wrap items-center mb-4">
        <Button
          aria-pressed={!month && !weekly}
          secondary={weekly}
          onClick={() => {
            week(false);
            expand(false);
          }}
        >
          Day
        </Button>
        <Button
          aria-pressed={!month && weekly}
          secondary={!weekly}
          onClick={() => {
            week(true);
            expand(false);
          }}
        >
          Week
        </Button>
        <Button
          secondary={!month}
          aria-pressed={month}
          onClick={() => expand(true)}
        >
          Month
        </Button>
        <Button secondary onClick={() => select(day())}>
          Today
        </Button>
        <button aria-label="Previous" onClick={() => change(-1)}>
          <ChevronLeft />
        </button>
        <input
          className="!w-auto"
          aria-label="View date"
          type="date"
          value={date}
          onChange={(e) => e.target.value && select(e.target.value)}
        />
        <button aria-label="Next" onClick={() => change(1)}>
          <ChevronRight />
        </button>
      </div>
      {month && (
        <article className="grid grid-cols-7 gap-1 mb-5">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
            <small key={d}>{d}</small>
          ))}
          {days.map((d, i) => {
            const count =
              tasks.filter((t) => t.due === d).length +
              plans.filter((p) => p.date === d).length +
              revisions.filter((r) => r.value.date === d).length +
              exams.filter((p) => p.exam === d).length;
            return (
              <button
                key={d}
                style={{
                  gridColumnStart: i
                    ? undefined
                    : new Date(first + "T12:00:00").getDay() + 1,
                }}
                className={
                  "rounded-xl py-3 " + (count ? "bg-indigo-500/30" : "")
                }
                aria-label={d + " · " + count + " activities"}
                onClick={() => {
                  select(d);
                  expand(false);
                  week(false);
                }}
              >
                {i + 1}
                {count > 0 && (
                  <span className="block text-xs text-cyan-300">{count}</span>
                )}
              </button>
            );
          })}
        </article>
      )}
      {!!revisions.length && (
        <article className="mb-4">
          <small>REVISION SCHEDULE</small>
          {revisions
            .filter((r) => !r.value.done)
            .map(({ label, value: r }) => (
              <div
                className="flex flex-wrap items-center gap-3 mt-3"
                key={label}
              >
                <Link
                  to="/app/tutor"
                  state={{
                    ownerId,
                    topicId: r.topicId,
                    question: "Test my understanding of " + r.topic,
                  }}
                >
                  {r.topic} · {r.date}
                </Link>
                <button
                  disabled={busy}
                  onClick={() =>
                    run(
                      () =>
                        saveStudy(ownerId, "revision", label, {
                          ...r,
                          done: true,
                        }),
                      "Revision complete.",
                    )
                  }
                >
                  Mark reviewed
                </button>
              </div>
            ))}
          {revisions.every((r) => r.value.done) && (
            <p>All revisions complete.</p>
          )}
        </article>
      )}
      {overdue.length > 0 && (
        <article className="mb-4">
          <small>OVERDUE</small>
          {overdue.map(row)}
        </article>
      )}
      <div className="grid gap-3">
        {days.map((d) => {
          const sessions = plans.filter((s) => s.date === d);
          const items = tasks.filter((t) => t.due === d);
          return (
            <article key={d}>
              <small>
                {d === day() ? "TODAY · " : ""}
                {new Date(d + "T12:00:00").toLocaleDateString(undefined, {
                  weekday: "long",
                  month: "short",
                  day: "numeric",
                })}
              </small>
              {sessions.map((s, i) => (
                <Link
                  className="row"
                  key={i}
                  to={
                    "/app/learn?tab=plan&subject=" +
                    encodeURIComponent(s.subject)
                  }
                >
                  {s.done ? "✓" : "→"} {s.subject} · {s.minutes} min · {s.slot}{" "}
                  · {s.topic}
                </Link>
              ))}
              {exams
                .filter((p) => p.exam === d)
                .map((p) => (
                  <p key={p.subject}>Exam · {p.subject}</p>
                ))}
              {revisions
                .filter((r) => r.value.date === d && !r.value.done)
                .map((r) => (
                  <p key={r.id}>Revision · {r.value.topic}</p>
                ))}
              {items.length ||
              sessions.length ||
              exams.some((p) => p.exam === d) ||
              revisions.some((r) => r.value.date === d && !r.value.done) ? (
                items.map(row)
              ) : (
                <p className="mt-2">No tasks scheduled</p>
              )}
            </article>
          );
        })}
      </div>
    </>
  );
}
