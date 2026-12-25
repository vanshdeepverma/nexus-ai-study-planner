import { domainFor } from "../../../packages/shared/workspace";
import SubjectField from "./SubjectField";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { javaPaper } from "../../../packages/shared/java";
import {
  examResult,
  examSchema,
  type Exam,
} from "../../../packages/shared/learning";
import { post, saveStudy, type Props } from "./db";
import { Button } from "./components/ui/button";
export default function Exams({ data, run, busy }: Props) {
  const papers = data.records
    .filter((r) => r.kind === "exam")
    .flatMap((r) => {
      const result = examSchema.safeParse(r.payload);
      return result.success ? [{ id: r.label, exam: result.data }] : [];
    });
  const [params, set] = useSearchParams();
  const active = papers.find((p) => p.id === params.get("id"));
  const [custom, change] = useState(
    !!params.get("doc") ||
      !["Computing", "Engineering"].includes(
        domainFor(data.student.course, data.records, data.subjects),
      ),
  );
  const [examSubject, setExamSubject] = useState(
    () => data.docs.find((d) => d.id === params.get("doc"))?.subject ?? "",
  );
  const open = (id: string) => set({ tab: "exam", id });
  if (active)
    return (
      <Sit
        ownerId={data.ownerId}
        key={active.id}
        {...active}
        run={run}
        busy={busy}
      />
    );
  return (
    <>
      <small>EXAM SIMULATOR</small>
      <h2>Timed practice</h2>
      {papers.map((p) => (
        <button
          key={p.id}
          className="row w-full justify-between"
          onClick={() => open(p.id)}
        >
          {p.exam.title} · {new Date(p.exam.started).toLocaleDateString()}
          <b>
            {p.exam.submitted
              ? "Report"
              : Date.now() >= p.exam.end
                ? "Finish expired test"
                : "Resume"}{" "}
            →
          </b>
        </button>
      ))}
      <form
        className="panel grid sm:grid-cols-2 gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          run(async () => {
            const subject = custom ? String(f.get("subject")).trim() : "Java";
            const paper = custom
              ? await (
                  await post(data.ownerId, "paper", {
                    subject,
                    pattern: String(f.get("pattern")),
                    count: Number(f.get("count")),
                    coding: Number(f.get("coding")),
                    doc: f.get("doc") || undefined,
                  })
                ).json()
              : javaPaper;
            const started = Date.now(),
              id = crypto.randomUUID();
            const exam = examSchema.parse({
              ...paper,
              title: custom
                ? subject + " practice exam"
                : "Programming Abstractions · Java",
              subject,
              started,
              end: started + Number(f.get("duration")) * 60000,
              marks: Number(f.get("marks")),
              codeMarks: Number(f.get("codeMarks")),
              answers: Array(paper.questions.length).fill(-1),
              solutions: Array(paper.coding.length).fill(""),
            });
            await saveStudy(data.ownerId, "exam", id, exam);
            open(id);
          });
        }}
      >
        <label className="sm:col-span-2">
          Paper
          <select
            value={custom ? "custom" : "java"}
            onChange={(e) => change(e.target.value === "custom")}
          >
            <option value="java">
              Programming Abstractions · Java · 40 MCQs + 2 coding problems
            </option>
            <option value="custom">Generate a custom paper with AI</option>
          </select>
        </label>
        {custom && (
          <>
            <SubjectField
              suggestions={data.subjects}
              required
              value={examSubject}
              onChange={(e) => setExamSubject(e.target.value)}
            />
            <label>
              Source
              <select
                name="doc"
                defaultValue={params.get("doc") || ""}
                onChange={(e) => {
                  const subject = data.docs.find(
                    (d) => d.id === e.target.value,
                  )?.subject;
                  if (subject) setExamSubject(subject);
                }}
              >
                <option value="">General knowledge</option>
                {data.docs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              MCQs
              <input
                name="count"
                type="number"
                defaultValue={5}
                required
                min={1}
                max={40}
              />
            </label>
            <label>
              Coding questions
              <input
                name="coding"
                type="number"
                required
                min={0}
                max={4}
                defaultValue={0}
              />
            </label>
            <label className="sm:col-span-2">
              Syllabus & university exam pattern
              <textarea
                required
                name="pattern"
                maxLength={1500}
                placeholder="Topics, question style and difficulty"
              />
            </label>
          </>
        )}
        <label>
          Time in minutes
          <input
            type="number"
            required
            name="duration"
            min={1}
            max={300}
            defaultValue={90}
          />
        </label>
        <label>
          Marks per MCQ
          <input
            type="number"
            name="marks"
            min={1}
            max={10}
            required
            defaultValue={1}
          />
        </label>
        <label>
          Marks per coding problem
          <input
            type="number"
            name="codeMarks"
            min={1}
            max={100}
            required
            defaultValue={10}
          />
        </label>
        <p>
          Practice paper only. The timer continues if you leave. Unanswered
          questions earn zero. Coding marks are AI estimates.
        </p>
        <Button disabled={busy}>
          {busy ? "Preparing…" : "Start timed exam"}
        </Button>
      </form>
    </>
  );
}
function Sit({
  ownerId,
  id,
  exam,
  run,
  busy,
}: { ownerId: string; id: string; exam: Exam } & Pick<Props, "run" | "busy">) {
  const key = "nexus-exam-" + ownerId + ":" + id;
  const [e, set] = useState(() => {
    if (exam.submitted) return exam;
    try {
      const saved = examSchema.parse(
        JSON.parse(localStorage.getItem(key) || "null"),
      );
      if (saved.started === exam.started)
        return { ...exam, answers: saved.answers, solutions: saved.solutions };
    } catch {}
    return exam;
  });
  const [now, tick] = useState(Date.now);
  const left = Math.max(0, Math.ceil((e.end - now) / 1000)),
    closed = !!e.submitted || !left;
  const [draftError, warn] = useState(false);
  function edit(newExam: Exam) {
    if (Date.now() >= e.end || busy) return;
    set(newExam);
    try {
      localStorage.setItem(key, JSON.stringify(newExam));
      warn(false);
    } catch {
      warn(true);
    }
  }
  function finish() {
    run(async () => {
      const done = { ...e, submitted: Math.min(Date.now(), e.end) };
      await saveStudy(ownerId, "exam", id, done);
      set(done);
      try {
        localStorage.removeItem(key);
      } catch {
        /* Submission already persisted. */
      }
      window.scrollTo(0, 0);
    });
  }
  useEffect(() => {
    if (closed) return;
    const t = setInterval(() => tick(Date.now()), 500);
    return () => clearInterval(t);
  }, [closed]);
  useEffect(() => {
    if (!left && !e.submitted) finish();
  }, [left === 0]);
  const r = examResult(e);
  const skipped = r.blank + e.solutions.filter((s) => !s.trim()).length;
  function submit() {
    if (
      !closed &&
      skipped &&
      !window.confirm(
        `You have ${skipped} unanswered question${skipped === 1 ? "" : "s"}. Submit anyway? You cannot change your answers afterwards.`,
      )
    )
      return;
    finish();
  }
  return (
    <>
      <Link to="/app/learn?tab=exam">← All exams</Link>
      <h2>{e.title}</h2>
      {draftError && !e.submitted && (
        <p role="alert">
          Draft storage is unavailable. Keep this tab open until you submit.
        </p>
      )}
      {e.submitted ? (
        <article>
          <small>PERFORMANCE REPORT</small>
          <h3>
            {r.hits}/{e.questions.length} MCQs correct · {r.blank} skipped
          </h3>
          <p>
            MCQ readiness estimate ·{" "}
            {Math.round((r.hits * 100) / e.questions.length)}% on this paper
          </p>
          {e.coding.length && !e.feedback ? (
            <Button
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const feedback = await (
                    await post(ownerId, "mark", {
                      coding: e.coding,
                      solutions: e.solutions,
                      max: e.codeMarks,
                    })
                  ).json();
                  const revised = examSchema.parse({ ...e, feedback });
                  await saveStudy(ownerId, "exam", id, revised);
                  set(revised);
                })
              }
            >
              Get coding feedback & estimated marks
            </Button>
          ) : (
            <h3>
              Total · {r.earned}/{r.total}
            </h3>
          )}
        </article>
      ) : (
        <div className="exam-clock">
          <b>
            {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")} ·{" "}
            {r.blank} MCQs left
          </b>
          <Button disabled={busy} onClick={submit}>
            Submit exam
          </Button>
        </div>
      )}
      {!e.submitted && (
        <p>
          Draft answers are saved on this device. Return on the same device to
          finish.
        </p>
      )}
      <nav aria-label="Jump to question" className="flex flex-wrap gap-2 my-4">
        {e.questions.map((_, i) => (
          <a
            key={i}
            href={"#mcq-" + i}
            aria-label={
              "Question " +
              (i + 1) +
              (e.answers[i] === -1 ? ", unanswered" : ", answered")
            }
            className={
              "rounded-lg border border-white/20 p-2 text-center min-w-10 " +
              (e.answers[i] !== -1 ? "bg-violet-600 text-white" : "")
            }
          >
            {i + 1}
          </a>
        ))}
        {e.coding.map((_, i) => (
          <a
            className="rounded-lg border border-white/20 p-2"
            key={i}
            href={"#coding-" + i}
          >
            Coding {i + 1}
          </a>
        ))}
      </nav>
      {e.questions.map((q, i) => (
        <article id={"mcq-" + i} key={i} className="mt-4 scroll-mt-40">
          <h3>
            {i + 1}. {q.question}
          </h3>
          {q.choices.map((c, j) => (
            <label className="row" key={j}>
              <input
                name={"q" + i}
                type="radio"
                checked={e.answers[i] === j}
                disabled={closed || busy}
                onChange={() =>
                  edit({
                    ...e,
                    answers: e.answers.map((a, k) => (i === k ? j : a)),
                  })
                }
              />
              {c}
            </label>
          ))}
          {e.submitted && (
            <p>
              {e.answers[i] === q.correct
                ? "Correct"
                : "Answer · " + q.choices[q.correct]}{" "}
              · {q.explanation}
            </p>
          )}
        </article>
      ))}
      {e.coding.map((q, i) => (
        <article id={"coding-" + i} className="mt-4 scroll-mt-40" key={i}>
          <h3>
            Coding {i + 1} · {e.codeMarks} marks
          </h3>
          <p>{q.prompt}</p>
          <textarea
            className="font-mono mt-3"
            rows={10}
            aria-label={"Solution " + (i + 1)}
            maxLength={8000}
            disabled={closed || busy}
            value={e.solutions[i]}
            onChange={(event) =>
              edit({
                ...e,
                solutions: e.solutions.map((a, k) =>
                  k === i ? event.target.value : a,
                ),
              })
            }
          />
          {e.submitted && <p>{q.rubric}</p>}
          {e.feedback && (
            <p>
              {e.feedback[i].score}/{e.codeMarks} · {e.feedback[i].comment}
            </p>
          )}
        </article>
      ))}
    </>
  );
}
