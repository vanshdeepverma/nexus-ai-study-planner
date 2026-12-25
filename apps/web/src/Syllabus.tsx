import { useState } from "react";
import { Link } from "react-router-dom";
import {
  blank,
  approved,
  draft,
  outline,
  stages,
  type Outline,
  type Topic,
} from "../../../packages/shared/syllabus";
import { syllabi } from "../../../packages/shared/workspace";
import {
  evidence,
  insights,
  normalized,
} from "../../../packages/shared/learning";
import { day, offset } from "../../../packages/shared";
import { post, saveStudy, type Props } from "./db";
import { Button } from "./components/ui/button";
import DocumentUpload from "./DocumentUpload";
export default function Syllabus(props: Props) {
  const {
    data: { docs, records, ownerId },
    busy,
    run,
  } = props;
  const saved = syllabi(records);
  const [id, choose] = useState(saved[0]?.label || ""),
    [doc, attach] = useState("");
  const active = saved.find((s) => s.label === id);
  const [review, edit] = useState<Outline>(),
    [filter, search] = useState("");
  const start = (v: Outline) => {
    edit(v);
    choose(crypto.randomUUID());
  };
  if (review) {
    function patch(i: number, value: Partial<Topic>) {
      edit(
        (v) =>
          v && {
            ...v,
            topics: v.topics.map((t, j) => (j === i ? { ...t, ...value } : t)),
          },
      );
    }
    return (
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            const result = approved.safeParse(review);
            if (!result.success) throw Error(result.error.issues[0].message);
            await saveStudy(ownerId, "syllabus", id, result.data);
            edit(undefined);
          }, "Syllabus saved.");
        }}
      >
        <h2>Review syllabus</h2>
        <p>
          Check the order, names and prerequisites. Only approved topics count
          toward progress.
        </p>
        <label>
          Syllabus name
          <input
            required
            maxLength={220}
            value={review.title}
            onChange={(e) => edit({ ...review, title: e.target.value })}
          />
        </label>
        {review.topics.map((t, i) => (
          <article key={t.id} className="grid sm:grid-cols-2 gap-3">
            <h3 className="sm:col-span-2">Topic {i + 1}</h3>
            {(["subject", "unit", "chapter", "topic"] as const).map((k) => (
              <label key={k} className="capitalize">
                {k}
                <input
                  required={k === "subject" || k === "topic"}
                  maxLength={220}
                  value={t[k]}
                  onChange={(e) => patch(i, { [k]: e.target.value })}
                />
              </label>
            ))}
            {(["subtopics", "concepts", "prerequisites"] as const).map((k) => (
              <label key={k}>
                {k} · one per line
                <textarea
                  defaultValue={t[k].join("\n")}
                  onChange={(e) =>
                    patch(i, {
                      [k]: e.target.value
                        .split("\n")
                        .map((s) => s.trim())
                        .filter(Boolean),
                    })
                  }
                />
              </label>
            ))}
            <label>
              <input
                type="checkbox"
                checked={t.coding}
                onChange={(e) => patch(i, { coding: e.target.checked })}
              />{" "}
              Programming
            </label>
            <button
              type="button"
              disabled={review.topics.length === 1}
              onClick={() =>
                edit({
                  ...review,
                  topics: review.topics.filter((x) => x.id !== t.id),
                })
              }
            >
              Remove topic
            </button>
          </article>
        ))}
        <div className="flex flex-wrap gap-4">
          <Button
            type="button"
            secondary
            disabled={review.topics.length >= 100}
            onClick={() => {
              const last = review.topics.at(-1)!;
              edit({
                ...review,
                topics: [
                  ...review.topics,
                  {
                    ...blank().topics[0],
                    subject: last.subject,
                    chapter: last.chapter,
                    unit: last.unit,
                  },
                ],
              });
            }}
          >
            Add topic
          </Button>
          <Button disabled={busy}>Approve syllabus</Button>
          <button
            disabled={busy}
            type="button"
            onClick={() => {
              choose(saved[0]?.label || "");
              edit(undefined);
            }}
          >
            Cancel
          </button>
        </div>
      </form>
    );
  }
  const results = insights(evidence(props.data.attempts, records));
  const topics = active?.value.topics || [],
    total = topics.length;
  const counts = stages.map(
    (stage) => topics.filter((t) => t.status === stage).length,
  );
  return (
    <>
      <small>CURRICULUM</small>
      <h2>My Syllabus</h2>
      <details open={!saved.length} className="panel mb-5">
        <summary>Add a syllabus</summary>
        <div className="mt-4">
          <DocumentUpload {...props} onUploaded={attach} />
        </div>
        <div className="flex gap-3 flex-wrap items-end">
          <label className="flex-1 min-w-0">
            Library document
            <select value={doc} onChange={(e) => attach(e.target.value)}>
              <option value="">Choose document</option>
              {docs
                .filter((d) => !d.status || d.status === "ready")
                .map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
            </select>
          </label>
          <Button
            disabled={!doc || busy}
            onClick={() =>
              run(async () => {
                start(
                  draft(
                    outline.parse(
                      await (
                        await post(ownerId, "analyze", { id: doc })
                      ).json(),
                    ),
                    doc,
                  ),
                );
              })
            }
          >
            {busy ? "Working…" : "Analyze syllabus"}
          </Button>
          <Button secondary disabled={busy} onClick={() => start(blank())}>
            Enter manually
          </Button>
        </div>
      </details>
      {active && (
        <>
          <div className="flex gap-4">
            <select
              aria-label="Active syllabus"
              value={id}
              onChange={(e) => {
                choose(e.target.value);
                search("");
              }}
            >
              {saved.map((s) => (
                <option key={s.id} value={s.label}>
                  {s.value.title}
                </option>
              ))}
            </select>
            <Button secondary onClick={() => edit(active.value)}>
              Edit syllabus
            </Button>
          </div>
          <h3 className="mt-6">
            {Math.round((counts[2] * 100) / total)}% complete
          </h3>
          <progress className="w-full" max={total} value={counts[2]} />
          <div className="metrics">
            {stages.map((s, i) => (
              <div key={s}>
                {s}
                <b>{counts[i]}</b>
              </div>
            ))}
          </div>
          <input
            type="search"
            aria-label="Find topics"
            placeholder="Search topics or units"
            value={filter}
            onChange={(e) => search(e.target.value)}
          />
          {topics
            .filter((t) =>
              [t.subject, t.unit, t.chapter, t.topic]
                .join(" ")
                .toLowerCase()
                .includes(filter.toLowerCase()),
            )
            .map((t) => (
              <article key={t.id} className="mt-4 grid gap-4">
                <small>
                  {[t.subject, t.unit, t.chapter].filter(Boolean).join(" / ")}
                </small>
                <h3>{t.topic}</h3>
                {(["subtopics", "concepts", "prerequisites"] as const).map(
                  (k) =>
                    t[k].length ? (
                      <p key={k}>
                        <b className="capitalize">{k}</b> · {t[k].join(", ")}
                      </p>
                    ) : null,
                )}
                {results
                  .filter(
                    (r) =>
                      r.subject === t.subject &&
                      normalized(r.topic) === normalized(t.topic),
                  )
                  .map((r) => (
                    <p key={r.id}>
                      Accuracy · {r.percent}% ({r.hits}/{r.total}){" "}
                      {r.percent < 70 ? "· Revision recommended" : ""}
                    </p>
                  ))}
                <label>
                  Progress
                  <select
                    aria-label="Progress"
                    disabled={busy}
                    value={t.status}
                    onChange={(e) => {
                      const status = e.target.value;
                      run(() =>
                        saveStudy(ownerId, "syllabus", id, {
                          ...active.value,
                          topics: topics.map((row) =>
                            row === t
                              ? {
                                  ...row,
                                  status,
                                  changed: new Date().toISOString(),
                                }
                              : row,
                          ),
                        }),
                      );
                    }}
                  >
                    {stages.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <div className="flex flex-wrap gap-4 text-sm text-cyan-300">
                  {["Explain Concept", "Teach Me", "Flashcards"].map((mode) => (
                    <Link
                      key={mode}
                      to="/app/tutor"
                      state={{
                        ownerId,
                        topicId: t.id,
                        mode: mode === "Flashcards" ? "Revision" : mode,
                        question:
                          (mode === "Flashcards"
                            ? "Create flashcards for "
                            : mode === "Teach Me"
                              ? "Teach me step by step about "
                              : "Explain ") + t.topic,
                      }}
                    >
                      {mode}
                    </Link>
                  ))}
                  {["MCQ", "Long answer", ...(t.coding ? ["Coding"] : [])].map(
                    (type) => (
                      <Link
                        key={type}
                        to={
                          "/app/quiz?custom=1&topic=" +
                          t.id +
                          "&type=" +
                          encodeURIComponent(type)
                        }
                      >
                        {type === "Long answer"
                          ? "Descriptive questions"
                          : type}
                      </Link>
                    ),
                  )}
                </div>
                <form
                  className="flex flex-wrap gap-3 items-end"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const date = new FormData(e.currentTarget).get("date");
                    run(
                      () =>
                        saveStudy(ownerId, "revision", t.id, {
                          topic: t.topic,
                          topicId: t.id,
                          subject: t.subject,
                          date,
                          done: false,
                        }),
                      "Revision scheduled.",
                    );
                  }}
                >
                  <label>
                    Revise on
                    <input
                      type="date"
                      required
                      name="date"
                      min={day()}
                      defaultValue={offset(day(), 1)}
                    />
                  </label>
                  <Button secondary disabled={busy}>
                    Schedule revision
                  </Button>
                </form>
              </article>
            ))}
        </>
      )}
    </>
  );
}
