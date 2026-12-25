import { Link } from "react-router-dom";
import { useState } from "react";
import { Sparkles, Clock3 } from "lucide-react";
import {
  academic,
  academics,
  syllabi,
  coach,
  read,
  session,
} from "../../../packages/shared/workspace";
import { analytics } from "../../../packages/shared/analytics";
import { day } from "../../../packages/shared";
import { Button } from "./components/ui/button";
import { post, saveStudy, type Props } from "./db";

export function Academic({ data, run, busy }: Props) {
  const current = academics(data.records);
  return (
    <details className="panel mt-5">
      <summary>Academic interests & preferences</summary>
      <form
        className="grid sm:grid-cols-2 gap-4 mt-5"
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          run(
            () =>
              saveStudy(
                data.ownerId,
                "academic",
                "preferences",
                academic.parse({ ...current, ...Object.fromEntries(form) }),
              ),
            "Preferences saved.",
          );
        }}
      >
        {(["degree", "interests", "preferences", "goals"] as const).map(
          (k, i) => (
            <label key={k}>
              {
                [
                  "Degree",
                  "Academic interests",
                  "How you like to learn",
                  "Personal goals",
                ][i]
              }
              <textarea
                rows={2}
                name={k}
                defaultValue={current[k]}
                maxLength={[120, 500, 500, 800][i]}
              />
            </label>
          ),
        )}
        <label>
          Current syllabus
          <select name="current" defaultValue={current.current}>
            <option value="">Most recent</option>
            {syllabi(data.records).map((s) => (
              <option key={s.label} value={s.label}>
                {s.value.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          Practice focus
          <select name="domain" defaultValue={current.domain}>
            {academic.shape.domain.options.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <Button disabled={busy} className="self-end">
          Save preferences
        </Button>
      </form>
    </details>
  );
}
function Chart({
  title,
  rows,
  percent = false,
}: {
  title: string;
  rows: { label: string; value: number }[];
  percent?: boolean;
}) {
  const max = percent ? 100 : Math.max(1, ...rows.map((r) => r.value));
  return (
    <article>
      <h3>{title}</h3>
      {!rows.length ? (
        <p>Complete an assessment to see results.</p>
      ) : (
        rows.map(({ label, value }, i) => (
          <div key={i} className="measure">
            <span title={label}>{label}</span>
            <progress aria-label={label} max={max} value={value} />
            <b>
              {value}
              {percent ? "%" : ""}
            </b>
          </div>
        ))
      )}
    </article>
  );
}
export function Dashboard({
  data,
  busy,
  run,
  compact = false,
  summary: a,
}: Props & { compact?: boolean; summary: ReturnType<typeof analytics> }) {
  const p = academics(data.records),
    s = data.student;
  const [logging, setLog] = useState(false);
  const recent = read(data.records, "coach", coach)[0];
  const weak = a.topics.filter((t) => t.percent < 70),
    strong = a.topics.filter((t) => t.percent >= 85);
  const summary = {
    accuracy: a.accuracy,
    change: a.delta,
    subjects: a.bySubject.slice(0, 10),
    topics: a.topics
      .slice(0, 15)
      .map((t) => ({ topic: t.topic, accuracy: t.percent, count: t.count })),
  };
  if (compact)
    return (
      <>
        <div className="flex flex-wrap gap-3 items-center my-4">
          <Link to="/app/profile" className="flex-1 text-sm text-slate-300">
            {[s.university, s.course, p.degree, "Semester " + s.semester]
              .filter(Boolean)
              .join(" · ")}
          </Link>
          <Button secondary onClick={() => setLog(!logging)}>
            <Clock3 size={16} /> Log study time
          </Button>
        </div>
        {logging && (
          <form
            className="panel grid gap-4 sm:grid-cols-2 mb-5"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              run(async () => {
                const entry = session.parse({
                  topic: f.get("topic"),
                  minutes: Number(f.get("minutes")),
                  date: f.get("date"),
                });
                if (entry.date > day())
                  throw Error("Choose today or an earlier date.");
                await saveStudy(
                  data.ownerId,
                  "session",
                  crypto.randomUUID(),
                  entry,
                );
                setLog(false);
              }, "Study session logged.");
            }}
          >
            <label>
              What did you study?
              <input name="topic" required maxLength={220} />
            </label>
            <label>
              Minutes studied
              <input name="minutes" type="number" min={1} max={720} required />
            </label>
            <label>
              Session date
              <input
                name="date"
                type="date"
                max={day()}
                defaultValue={day()}
                required
              />
            </label>
            <Button className="self-end" disabled={busy}>
              Save session
            </Button>
          </form>
        )}
        {syllabi(data.records)[0] && (
          <Link className="block mb-4" to="/app/syllabus">
            Current syllabus · {syllabi(data.records)[0].value.title} →
          </Link>
        )}
        <div className="metrics">
          {[
            ["Accuracy", a.accuracy == null ? "—" : a.accuracy + "%"],
            ["Average quiz", a.mean == null ? "—" : a.mean + "%"],
            ["Study time", a.totals["Study minutes"] + " min"],
            ["Streak", a.current + " days"],
          ].map(([name, value]) => (
            <div key={name}>
              {name}
              <b>{value}</b>
            </div>
          ))}
        </div>
      </>
    );
  return (
    <>
      <details className="panel mb-5">
        <summary>All learning statistics</summary>
        <div className="metrics">
          {Object.entries(a.totals).map(([key, n]) => (
            <div key={key}>
              {key}
              <b>{n}</b>
            </div>
          ))}
        </div>
        <p>
          Study time counts logged minutes. Quiz averages use percentages.
          Accuracy counts graded questions.
        </p>
      </details>
      <div className="cards my-5">
        <Chart title="This week · activity" rows={a.week} />
        <article>
          <h3>Learning insights</h3>
          {a.bySubject.length ? (
            <>
              <p>
                Highest accuracy · {a.bySubject[0].label} (
                {a.bySubject[0].value}%)
              </p>
              {a.delta != null && (
                <p>
                  Last two quizzes · {a.delta > 0 ? "+" : ""}
                  {a.delta} percentage points
                </p>
              )}
              {weak.length > 0 && (
                <p>
                  Review next ·{" "}
                  {weak
                    .slice(0, 3)
                    .map((t) => t.topic)
                    .join(", ")}
                </p>
              )}
              {strong.length > 0 && (
                <p>
                  Strong topics ·{" "}
                  {strong
                    .slice(0, 3)
                    .map((t) => t.topic)
                    .join(", ")}
                </p>
              )}
              <Button
                secondary
                className="mt-3"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    const insight = coach.parse(
                      await (await post(data.ownerId, "coach", summary)).json(),
                    );
                    await saveStudy(data.ownerId, "coach", "latest", insight);
                  })
                }
              >
                <Sparkles size={16} /> {busy ? "Working…" : "Get AI advice"}
              </Button>
              {recent && (
                <div className="mt-3">
                  <small>
                    Saved advice ·{" "}
                    {new Date(
                      recent.updated_at || recent.created_at,
                    ).toLocaleDateString()}
                  </small>
                  <p>{recent.value.summary}</p>
                  <b>{recent.value.next}</b>
                </div>
              )}
            </>
          ) : (
            <p>Take a quiz to unlock recommendations based on your answers.</p>
          )}
          <Link
            className="block mt-3 text-cyan-300"
            to={weak.length ? "/app/learn?tab=review" : "/app/quiz"}
          >
            {weak.length ? "Review missed questions" : "Take a quiz"} →
          </Link>
        </article>
      </div>
      <details className="panel mb-5">
        <summary>Performance over time</summary>
        <div className="cards mt-4">
          <Chart title="Quiz history" percent rows={a.history.slice(-8)} />
          <Chart title="Subjects" percent rows={a.bySubject} />
          <Chart
            title="Topics"
            percent
            rows={a.topics.map((t) => ({ label: t.topic, value: t.percent }))}
          />
          <Chart
            title="Cumulative questions correct"
            rows={a.history
              .slice(-8)
              .map((r, i, rows) => ({
                label: new Date(r.time).toLocaleDateString(),
                value: a.history
                  .slice(0, a.history.length - rows.length + i + 1)
                  .reduce((n, v) => n + v.hits, 0),
              }))}
          />
        </div>
      </details>
    </>
  );
}
