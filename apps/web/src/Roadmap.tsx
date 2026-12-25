import { syllabi } from "../../../packages/shared/workspace";
import SubjectField from "./SubjectField";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { day, offset } from "../../../packages/shared";
import {
  evidence,
  insights,
  planSchema,
  schedule,
  type Plan,
} from "../../../packages/shared/learning";
import { Button } from "./components/ui/button";
import { saveStudy, post, type Props } from "./db";
export default function Roadmap({ data, busy, run }: Props) {
  const [params] = useSearchParams();
  const [draftSubject, select] = useState(
    data.subjects.find((s) => s === params.get("subject")) ??
      data.records.find(
        (r) => r.kind === "plan" && data.subjects.includes(r.label),
      )?.label ??
      data.subjects[0] ??
      "",
  );
  const subject = draftSubject.trim();
  const items = evidence(data.attempts, data.records);
  const saved = planSchema.safeParse(
    data.records.find((r) => r.kind === "plan" && r.label === subject)?.payload,
  ).data;
  const defaults = insights(items)
    .filter((t) => t.subject === subject)
    .map((t) => t.topic);
  const [limit, more] = useState(8);
  const outlines = syllabi(data.records);
  const [outline, setOutline] = useState(saved?.outline || "");
  const selected = outlines.find((o) => o.label === outline);
  const available = selected?.value.topics
    .filter((t) => t.subject === subject)
    .map((t) => t.topic);
  const days = saved ? schedule(saved, items, day(), data.records) : [];
  const save = (p: Plan) => saveStudy(data.ownerId, "plan", subject, p);
  return (
    <>
      <small>PERSONALIZED ROADMAP</small>
      <h2>Plan your study time</h2>
      <form
        className="panel grid sm:grid-cols-3 gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          run(async () => {
            const topics = Array.from(
              new Set(
                String(form.get("topics"))
                  .split(/\n|,/)
                  .map((x) => x.trim())
                  .filter(Boolean),
              ),
            );
            const p = planSchema.safeParse({
              subject,
              topics,
              exam: form.get("exam"),
              minutes: Number(form.get("minutes")),
              done: saved?.done ?? [],
              weekdays: form.getAll("weekday").map(Number),
              slot: form.get("slot"),
              outline: outline || undefined,
            });
            if (!p.success)
              throw Error(
                "Choose at least one day and enter 1–100 topics, up to 220 characters each, and 10–480 minutes.",
              );
            await save(p.data);
          }, "Roadmap saved.");
        }}
      >
        {!!outlines.length && (
          <label className="sm:col-span-3">
            Use approved syllabus
            <select
              value={outline}
              onChange={(e) => {
                setOutline(e.target.value);
                const source = outlines.find((o) => o.label === e.target.value);
                if (source) select(source.value.topics[0].subject);
              }}
            >
              <option value="">Manual or suggested topics</option>
              {outlines.map((o) => (
                <option key={o.label} value={o.label}>
                  {o.value.title}
                </option>
              ))}
            </select>
          </label>
        )}
        {selected && (
          <div className="sm:col-span-3 flex flex-wrap gap-3">
            {[...new Set(selected.value.topics.map((t) => t.subject))].map(
              (s) => (
                <button
                  type="button"
                  key={s}
                  aria-pressed={subject === s}
                  onClick={() => select(s)}
                >
                  {s}
                </button>
              ),
            )}
          </div>
        )}
        <SubjectField
          required
          suggestions={data.subjects}
          value={draftSubject}
          disabled={busy}
          onChange={(e) => {
            select(e.target.value);
            setOutline(
              planSchema.safeParse(
                data.records.find(
                  (r) => r.kind === "plan" && r.label === e.target.value,
                )?.payload,
              ).data?.outline || "",
            );
            more(8);
          }}
        />
        <label>
          Exam date
          <input
            required
            key={saved?.subject ?? "new"}
            name="exam"
            type="date"
            min={offset(day(), 1)}
            max={offset(day(), 365)}
            defaultValue={saved?.exam ?? offset(day(), 14)}
          />
        </label>
        <label>
          Minutes per day
          <input
            key={saved?.subject ?? "new"}
            name="minutes"
            type="number"
            min={10}
            max={480}
            defaultValue={saved?.minutes ?? 30}
            required
          />
        </label>
        <label>
          Preferred time
          <select
            name="slot"
            key={subject}
            defaultValue={saved?.slot || "Flexible"}
          >
            {["Flexible", "Morning", "Afternoon", "Evening"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <fieldset
          className="sm:col-span-3 flex gap-4 flex-wrap"
          key={"days" + subject}
        >
          <legend>Study days</legend>
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d, i) => (
            <label key={d}>
              <input
                type="checkbox"
                name="weekday"
                value={i}
                defaultChecked={saved?.weekdays?.includes(i) ?? true}
              />{" "}
              {d}
            </label>
          ))}
        </fieldset>
        <label className="sm:col-span-3">
          Syllabus · one topic per line
          <textarea
            key={JSON.stringify([subject, outline, defaults])}
            name="topics"
            rows={4}
            maxLength={5000}
            defaultValue={(
              (available?.length && saved?.outline !== outline
                ? available
                : saved?.topics) ?? defaults
            ).join("\n")}
            placeholder="Paste your syllabus or add topics"
          />
        </label>
        <Button
          type="button"
          secondary
          disabled={busy || !subject}
          onClick={(e) => {
            const box = e.currentTarget.form!.elements.namedItem(
              "topics",
            ) as HTMLTextAreaElement;
            run(async () => {
              const { topics } = await (
                await post(data.ownerId, "syllabus", {
                  subject,
                  syllabus: box.value,
                  weak: defaults.slice(0, 10),
                  exam: String(new FormData(box.form!).get("exam")),
                  minutes: Number(new FormData(box.form!).get("minutes")),
                  weekdays: new FormData(box.form!)
                    .getAll("weekday")
                    .map(Number),
                  completed: saved?.done.slice(-20).map((s) => s.topic),
                })
              ).json();
              box.value = topics.join("\n");
            }, "Review the proposed topics, then save your roadmap.");
          }}
        >
          Suggest topics with AI
        </Button>
        <Button disabled={busy || !subject}>Save roadmap</Button>
      </form>
      {saved && (
        <section className="mt-6">
          <h3>
            {saved.subject} · {saved.done.length} session
            {saved.done.length === 1 ? "" : "s"} completed
          </h3>
          {subject === "Java" && (
            <div className="flex gap-3 my-3 flex-wrap">
              <Button asChild>
                <Link to="/app/learn?tab=exam">40 MCQs + coding mock</Link>
              </Button>
              <Button asChild secondary>
                <Link to="/app/learn?tab=lab">Open Java lab</Link>
              </Button>
            </div>
          )}
          <p>
            We prioritize lower quiz scores and rebalance unfinished work each
            day. Each subject has its own time budget.
          </p>
          {!days.length && <p>No sessions left before the exam.</p>}
          {saved.topics.some(
            (t) =>
              !days.some((d) => d.topic === t) &&
              !saved.done.some((d) => d.topic === t),
          ) && (
            <p role="alert">
              Some topics won’t fit. Increase daily minutes or extend the
              deadline.
            </p>
          )}
          {days.slice(0, limit).map((slot, i) => (
            <article className="mt-3" key={i}>
              <small>
                {slot.date === day() ? "TODAY" : slot.date} · {slot.minutes} MIN
                · {saved.slot} · {slot.focus.toUpperCase()}
              </small>
              <h3>{slot.topic}</h3>
              <div className="flex gap-3 flex-wrap">
                <Button secondary asChild>
                  <Link
                    to={
                      (slot.focus === "Practice"
                        ? "/app/quiz?"
                        : "/app/tutor?") + new URLSearchParams({ subject })
                    }
                    state={{
                      ownerId: data.ownerId,
                      topic: slot.topic,
                      question:
                        (slot.focus === "Recall"
                          ? "Test my recall of "
                          : "Teach me ") + slot.topic,
                    }}
                  >
                    {slot.focus === "Practice" ? "Take quiz" : "Open tutor"}
                  </Link>
                </Button>
                {slot.date === day() && (
                  <Button
                    disabled={busy}
                    onClick={() =>
                      run(
                        () => save({ ...saved, done: [...saved.done, slot] }),
                        "Study session completed.",
                      )
                    }
                  >
                    Mark complete
                  </Button>
                )}
              </div>
            </article>
          ))}
          {days.length > limit && (
            <Button
              secondary
              className="mt-4"
              onClick={() => more((v) => v + 14)}
            >
              Show more sessions
            </Button>
          )}
        </section>
      )}
    </>
  );
}
