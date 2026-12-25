import { cloudEnabled } from "./deviceAssets";
import { useState, useRef, useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { z } from "zod";
import {
  config,
  generated,
  assessment,
  answers,
  objective,
  score,
  written,
  verdict,
  shapes,
  type Assessment,
  type Config,
} from "../../../packages/shared/assessment";
import { day, offset } from "../../../packages/shared";
import { read, syllabi } from "../../../packages/shared/workspace";
import { evidence, insights } from "../../../packages/shared/learning";
import { post, saveStudy, type Props } from "./db";
import { Button } from "./components/ui/button";

export default function Assessments(props: Props) {
  const { data, busy, run } = props;
  const [params, set] = useSearchParams();
  const list = read(data.records, "assessment", assessment);
  const active = list.find((s) => s.label === params.get("id"));
  const outlines = syllabi(data.records),
    items = evidence(data.attempts, data.records);
  const origin = outlines.find((s) =>
    s.value.topics.some((t) => t.id === params.get("topic")),
  );
  const [source, select] = useState<Config["source"]>(
    origin ? "Syllabus" : params.has("doc") ? "Document" : "Topic or prompt",
  );
  const [outline, choose] = useState(origin?.label || outlines[0]?.label || "");
  const [filters, filter] = useState<string[]>([]);
  const [selected, mark] = useState<string[]>(
    origin ? [params.get("topic")!] : [],
  );
  const all = outlines.find((o) => o.label === outline)?.value.topics || [];
  const levels = ["subject", "unit", "chapter"] as const;
  const available = (n: number) =>
    all.filter((t) =>
      levels.slice(0, n).every((k, i) => !filters[i] || t[k] === filters[i]),
    );
  const selectedTopics = available(3).filter(
    (t) => !selected.length || selected.includes(t.id),
  );
  const exams = new Set(
    data.records.filter((r) => r.kind === "exam").map((r) => r.label),
  );
  const signals = insights(
    items.filter((t) => source !== "Exam performance" || exams.has(t.attempt)),
  )
    .filter((t) => source === "Exam performance" || t.percent < 70)
    .slice(0, 20);
  const open = (id: string) => set({ custom: "1", id });
  if (active)
    return (
      <Take
        key={active.label}
        id={active.label}
        test={active.value}
        {...props}
      />
    );
  return (
    <>
      <Link to="/app/quiz">← Practice quizzes</Link>
      <h2>Custom assessment</h2>
      <form
        className="panel grid sm:grid-cols-2 gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          run(async () => {
            const document = data.docs.find((d) => d.id === f.get("doc"));
            const scope =
              source === "Syllabus"
                ? selectedTopics
                : source === "Weak topics" || source === "Exam performance"
                  ? signals
                  : [];
            const prompt = String(f.get("prompt") || "").trim();
            const parsed = config.safeParse({
              source,
              prompt,
              subject:
                String(f.get("subject") || "").trim() ||
                scope[0]?.subject ||
                document?.subject ||
                document?.name.slice(0, 220) ||
                prompt.slice(0, 220) ||
                "General",
              topics: scope.map((t) => ({
                subject: t.subject,
                topic: t.topic.slice(0, 220),
                ...("chapter" in t
                  ? { id: t.id, chapter: t.chapter, unit: t.unit }
                  : {}),
              })),
              outline: source === "Syllabus" ? outline : undefined,
              doc: document?.id,
              kind: f.get("kind"),
              difficulty: f.get("difficulty"),
              instant: f.get("timing") === "Immediately",
              count: Number(f.get("count")),
              minutes: Number(f.get("minutes")),
              marks: Number(f.get("marks")),
              penalty: Number(f.get("penalty")),
            });
            if (!parsed.success) throw Error(parsed.error.issues[0].message);
            const settings = parsed.data;
            const paper = generated.parse(
              await (await post(data.ownerId, "assessment", settings)).json(),
            );
            const id = crypto.randomUUID();
            await saveStudy(data.ownerId, "assessment", id, {
              config: settings,
              ...paper,
              responses: paper.questions.map(() => []),
              results: paper.questions.map(() => null),
              started: Date.now(),
            });
            open(id);
          });
        }}
      >
        <label>
          Source
          <select
            aria-label="Source"
            value={source}
            onChange={(e) => select(e.target.value as Config["source"])}
          >
            {config.shape.source.options.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        {source === "Topic or prompt" && (
          <label>
            Subject (optional)
            <input name="subject" maxLength={220} />
          </label>
        )}
        {source === "Document" && !cloudEnabled && (
          <p className="text-sm sm:col-span-2">
            Use your document for multiple choice, multiple select, true or
            false, or fill-in practice without a model download. Answers follow
            the original wording.
          </p>
        )}
        {source === "Document" && (
          <label>
            Document
            <select required name="doc" defaultValue={params.get("doc") || ""}>
              <option value="">Choose a document</option>
              {data.docs
                .filter((d) => !d.status || d.status === "ready")
                .map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
            </select>
          </label>
        )}
        {source === "Syllabus" && (
          <>
            <label>
              Syllabus
              <select
                required
                value={outline}
                onChange={(e) => {
                  choose(e.target.value);
                  filter([]);
                  mark([]);
                }}
              >
                <option value="">Choose syllabus</option>
                {outlines.map((o) => (
                  <option key={o.label} value={o.label}>
                    {o.value.title}
                  </option>
                ))}
              </select>
            </label>
            {levels.map((k, i) => (
              <label key={k} className="capitalize">
                {k}
                <select
                  value={filters[i] || ""}
                  onChange={(e) => {
                    filter([...filters.slice(0, i), e.target.value]);
                    mark([]);
                  }}
                >
                  <option value="">All</option>
                  {[
                    ...new Set(
                      available(i)
                        .map((t) => t[k])
                        .filter(Boolean),
                    ),
                  ].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
            ))}
            <details className="sm:col-span-2">
              <summary>
                {selected.length || available(3).length} topics · choose
                specific topics
              </summary>
              {available(3).map((t) => (
                <label key={t.id} className="flex items-center gap-2 mt-2">
                  <input
                    type="checkbox"
                    checked={selected.includes(t.id)}
                    onChange={(e) =>
                      mark(
                        e.target.checked
                          ? [...selected, t.id]
                          : selected.filter((id) => id !== t.id),
                      )
                    }
                  />
                  {t.subject} · {t.topic}
                </label>
              ))}
            </details>
          </>
        )}
        {(source === "Weak topics" || source === "Exam performance") && (
          <p>
            {signals.length
              ? signals.map((t) => t.topic + " (" + t.percent + "%)").join(", ")
              : "No qualifying results yet. Try a topic or a document."}
          </p>
        )}
        <label className="sm:col-span-2">
          What should the questions cover?
          <textarea
            name="prompt"
            required={source === "Topic or prompt"}
            maxLength={2500}
            placeholder="e.g. Compare reflection and refraction"
          />
        </label>
        <label>
          Question type
          <select name="kind" defaultValue={params.get("type") || "MCQ"}>
            {shapes.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label>
          Difficulty
          <select name="difficulty">
            {config.shape.difficulty.options.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </label>
        {(
          [
            ["count", "Questions", 5, 1, 20],
            ["minutes", "Minutes (0 for untimed)", 0, 0, 180],
            ["marks", "Marks per question", 1, 1, 100],
            ["penalty", "Deduct per wrong answer", 0, 0, 100],
          ] as const
        ).map(([name, label, value, min, max]) => (
          <label key={name}>
            {label}
            <input
              name={name}
              required
              type="number"
              step={name === "penalty" ? 0.25 : 1}
              min={min}
              max={max}
              defaultValue={value}
            />
          </label>
        ))}
        <label>
          Show explanations
          <select name="timing">
            <option>After submission</option>
            <option>Immediately</option>
          </select>
        </label>
        <Button disabled={busy} className="self-end">
          {busy ? "Generating…" : "Create assessment"}
        </Button>
      </form>
      <h3 className="mt-5">Saved assessments</h3>
      {!list.length && <p>Your drafts and results will appear here.</p>}
      {list.map(({ value: v, label }) => (
        <button
          className="row justify-between w-full"
          key={label}
          onClick={() => open(label)}
        >
          <span>
            {v.config.subject} · {v.config.kind} ·{" "}
            {new Date(v.started).toLocaleDateString()}
          </span>
          <b>{v.submitted ? score(v).accuracy + "%" : "Resume"}</b>
        </button>
      ))}
    </>
  );
}

function Take({
  test,
  id,
  data,
  busy,
  run,
}: Props & { test: Assessment; id: string }) {
  const { config: c, questions } = test;
  const key = "nexus:test:" + data.ownerId + ":" + id;
  const [values, edit] = useState(() => {
    try {
      const saved = answers.parse(
        JSON.parse(sessionStorage.getItem(key) || "null"),
      );
      if (!test.submitted && saved.length === questions.length)
        return saved.map((v, i) => (test.results[i] ? test.responses[i] : v));
    } catch {}
    return test.responses;
  });
  const [now, tick] = useState(Date.now),
    once = useRef(false);
  const end = test.started + c.minutes * 60000,
    expired = !!c.minutes && end <= now;
  const remaining = Math.max(0, Math.ceil((end - now) / 1000));
  const grade = score(test);
  const groups = questions.reduce((m, q, i) => {
    const k = JSON.stringify([q.subject, q.topic]);
    const r = m.get(k) || {
      subject: q.subject,
      topic: q.topic,
      hits: 0,
      total: 0,
    };
    r.hits += Number(!!test.results[i]?.correct);
    r.total++;
    m.set(k, r);
    return m;
  }, new Map<string, { subject: string; topic: string; hits: number; total: number }>());
  function update(i: number, v: string[]) {
    if (
      test.submitted ||
      test.results[i] ||
      busy ||
      (c.minutes && Date.now() >= end)
    )
      return;
    const next = values.map((x, j) => (i === j ? v : x));
    edit(next);
    sessionStorage.setItem(key, JSON.stringify(next));
  }
  function save(index?: number, draft = false) {
    if (test.submitted || busy) return;
    run(
      async () => {
        const results = [...test.results],
          batch: number[] = [];
        if (!draft)
          questions.forEach((q, i) => {
            if (results[i] || (index !== undefined && index !== i)) return;
            if (written(c.kind) && values[i][0]?.trim()) batch.push(i);
            else
              results[i] = {
                correct: objective(q, values[i]),
                feedback: q.explanation.slice(0, 1600),
              };
          });
        while (batch.length) {
          const ids = batch.splice(0, 2);
          const items = ids.map((i) => ({
            question: questions[i].question,
            expected: questions[i].answers[0],
            answer: values[i][0],
          }));
          const grades = z
            .array(verdict)
            .length(ids.length)
            .parse(
              await (await post(data.ownerId, "evaluate", { items })).json(),
            );
          ids.forEach((i, j) => (results[i] = grades[j]));
        }
        const submitted =
          !draft && index === undefined ? Date.now() : undefined;
        await saveStudy(data.ownerId, "assessment", id, {
          ...test,
          responses: values,
          results,
          submitted,
        });
        if (submitted) {
          sessionStorage.removeItem(key);
          window.scrollTo(0, 0);
        }
      },
      draft ? "Draft saved." : "",
    );
  }
  useEffect(() => {
    if (!c.minutes || test.submitted) return;
    const timer = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [test.submitted, c.minutes]);
  useEffect(() => {
    if (expired && !busy && !once.current && !test.submitted) {
      once.current = true;
      save();
    }
  });
  return (
    <>
      <Link to="/app/quiz?custom=1">← All assessments</Link>
      <h2>{c.subject}</h2>
      <p>
        {c.kind} · {c.difficulty} · +{c.marks} correct · −{c.penalty} incorrect
        · blanks score zero
      </p>
      {written(c.kind) && (
        <p>
          AI feedback evaluates written reasoning. Code is reviewed without
          running it.
        </p>
      )}
      {test.submitted ? (
        <article className="my-4">
          <h3>
            {grade.points} / {grade.total} marks · {grade.accuracy}% accuracy
          </h3>
          {[...groups].map(([k, t]) => (
            <div key={k} className="flex flex-wrap items-center gap-4 my-3">
              <b>
                {t.topic} · {t.hits}/{t.total}
              </b>
              {t.hits < t.total && (
                <>
                  <Link
                    to="/app/tutor"
                    state={{
                      ownerId: data.ownerId,
                      question: "Help me review " + t.topic,
                    }}
                  >
                    Review with Tutor →
                  </Link>
                  <button
                    disabled={busy}
                    onClick={() =>
                      run(
                        () =>
                          saveStudy(
                            data.ownerId,
                            "revision",
                            c.topics.find(
                              (x) =>
                                x.topic === t.topic && x.subject === t.subject,
                            )?.id || k,
                            {
                              subject: t.subject,
                              topic: t.topic,
                              date: offset(day(), 1),
                              done: false,
                            },
                          ),
                        "Revision scheduled.",
                      )
                    }
                  >
                    Revise tomorrow
                  </button>
                </>
              )}
            </div>
          ))}
          <Link to="/app/learn?tab=review">Open spaced review →</Link>
        </article>
      ) : (
        !!c.minutes && (
          <small>
            {expired
              ? "Time is up · answers locked"
              : Math.floor(remaining / 60) + "m " + (remaining % 60) + "s left"}
          </small>
        )
      )}
      {questions.map((q, i) => {
        const locked = !!test.results[i] || expired || busy || !!test.submitted,
          checked = test.results[i];
        return (
          <article key={i} className="grid gap-3 my-4">
            <small>
              {q.subject} · {q.topic}
            </small>
            <h3>
              {i + 1}. {q.question}
            </h3>
            {q.choices.length ? (
              q.choices.map((choice) => (
                <label className="flex gap-3 items-center" key={choice}>
                  <input
                    type={c.kind === "Multiple select" ? "checkbox" : "radio"}
                    disabled={locked}
                    name={"q" + i}
                    checked={values[i].includes(choice)}
                    onChange={(e) =>
                      update(
                        i,
                        c.kind === "Multiple select"
                          ? e.target.checked
                            ? [...values[i], choice]
                            : values[i].filter((v) => v !== choice)
                          : [choice],
                      )
                    }
                  />
                  {choice}
                </label>
              ))
            ) : (
              <textarea
                disabled={locked}
                aria-label={"Answer " + (i + 1)}
                value={values[i][0] || ""}
                maxLength={4000}
                onChange={(e) => update(i, [e.target.value])}
              />
            )}
            {checked ? (
              <div>
                <b>
                  {checked.correct
                    ? "Correct"
                    : "Expected · " + q.answers.join(", ")}
                </b>
                <p>{checked.feedback}</p>
              </div>
            ) : (
              c.instant && (
                <Button
                  secondary
                  disabled={locked || !values[i].some((s) => s.trim())}
                  onClick={() => save(i)}
                >
                  Check answer
                </Button>
              )
            )}
          </article>
        );
      })}
      {!test.submitted && (
        <div className="flex gap-3">
          <Button disabled={busy} onClick={() => save()}>
            {busy ? "Saving…" : "Submit assessment"}
          </Button>
          <Button
            secondary
            disabled={busy || expired}
            onClick={() => save(undefined, true)}
          >
            Save draft
          </Button>
        </div>
      )}
    </>
  );
}
