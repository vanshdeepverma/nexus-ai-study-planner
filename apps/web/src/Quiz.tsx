import Assessments from "./Assessment";
import SubjectField from "./SubjectField";
import { useSearchParams, Link, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Practice } from "./Practice";
import { useState } from "react";
import { db, result, post, owned, type Props } from "./db";
import { options, quiz, grade, type Quiz } from "../../../packages/shared";
import { Button } from "./components/ui/button";
type Round = {
  subject: string;
  difficulty: string;
  topic: string;
  paper: Quiz;
  answers?: number[];
};
import Shelf from "./Shelf";
export default function Quizzes(props: Props) {
  const {
    data: { ownerId, subjects, attempts },
    run,
    busy,
  } = props;
  const [round, set] = useState<Round>();
  const [params] = useSearchParams();
  const { state } = useLocation();
  const reviewId = params.get("review");
  const attempt = attempts.find((a) => a.id === reviewId);
  const review = useQuery({
    queryKey: ["retry", ownerId, reviewId],
    enabled: !!attempt,
    queryFn: async () => {
      const record = await result(
        db()
          .from("attempts")
          .select("owner_id,review")
          .eq("owner_id", ownerId)
          .eq("id", reviewId!)
          .single(),
      );
      const { paper, answers } = owned(record!, ownerId).review;
      const parsed = quiz.parse(paper);
      grade(parsed, answers);
      return parsed.questions.filter((q, i) => q.correct !== answers[i]);
    },
  });
  if (params.has("custom")) return <Assessments {...props} />;
  if (reviewId)
    return (
      <>
        <small>ACTIVE RECALL</small>
        <h2>{attempt?.subject} review</h2>
        {!attempt || review.isError ? (
          <p>Could not load this quiz.</p>
        ) : review.data ? (
          review.data.length ? (
            <Practice key={reviewId} items={review.data} />
          ) : (
            <p>Every answer was correct.</p>
          )
        ) : (
          <p>Loading your questions…</p>
        )}
        <p className="my-4">Practice leaves your original score unchanged.</p>
        <Link to="/app/quiz">← Back to quizzes</Link>
      </>
    );
  return (
    <>
      <small>SELF-ASSESSMENT</small>
      <h2>Practice quizzes</h2>
      <Link className="block mb-4 text-cyan-300" to="/app/quiz?custom=1">
        Custom assessment →
      </Link>
      <Shelf {...props} area="Practice" />
      {!round ? (
        <form
          className="panel grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            const fields = new FormData(e.currentTarget);
            run(async () => {
              const topic = String(fields.get("topic")).trim();
              if (!topic) throw Error("Enter a topic to practice.");
              const request = options.parse({
                ...Object.fromEntries(fields),
                subject: String(fields.get("subject")).trim() || topic,
              });
              set({
                ...request,
                paper: quiz.parse(
                  await (await post(ownerId, "quiz", request)).json(),
                ),
              });
            });
          }}
        >
          <SubjectField
            suggestions={subjects}
            defaultValue={
              subjects.find((s) => s === params.get("subject")) ?? ""
            }
            placeholder="Leave blank to use the topic"
          />
          <label>
            Difficulty
            <select name="difficulty">
              {options.shape.difficulty.options.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label className="sm:col-span-2">
            Topic
            <input
              name="topic"
              defaultValue={
                state?.ownerId === ownerId ? (state.topic ?? "") : ""
              }
              required
              maxLength={250}
              placeholder="What do you want to practice?"
            />
          </label>
          <Button disabled={busy}>
            {busy ? "Loading…" : "Generate 5 questions"}
          </Button>
        </form>
      ) : (
        <form
          key={JSON.stringify(round)}
          className="grid gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            const fields = new FormData(e.currentTarget);
            run(async () => {
              const answers = round.paper.questions.map((_, i) =>
                Number(fields.get(String(i))),
              );
              const review = { ...round, answers };
              await result(
                db()
                  .from("attempts")
                  .insert({
                    owner_id: ownerId,
                    subject: round.subject,
                    difficulty: round.difficulty,
                    score: grade(round.paper, answers),
                    review,
                  }),
              );
              set(review);
              window.scrollTo(0, 0);
            });
          }}
        >
          {round.answers &&
            round.paper.questions.some(
              (q, i) => q.correct !== round.answers![i],
            ) && (
              <Button
                type="button"
                secondary
                onClick={() => {
                  set({ ...round, answers: undefined });
                  window.scrollTo(0, 0);
                }}
              >
                Retake full quiz
              </Button>
            )}
          <h3>
            {round.topic} ·{" "}
            {round.answers
              ? grade(round.paper, round.answers) + "/5"
              : round.difficulty}
          </h3>
          {round.paper.questions.map((q, i) => (
            <article key={i}>
              <h3>
                {i + 1}. {q.question}
              </h3>
              {q.choices.map((c, j) => (
                <label
                  key={j}
                  className={
                    "row " +
                    (round.answers && j === q.correct ? "text-cyan-300" : "")
                  }
                >
                  <input
                    type="radio"
                    required
                    name={String(i)}
                    value={j}
                    disabled={!!round.answers}
                    defaultChecked={round.answers?.[i] === j}
                  />
                  {c}
                </label>
              ))}
              {round.answers && (
                <p>
                  {round.answers[i] === q.correct
                    ? "Correct."
                    : "Correct answer · " + q.choices[q.correct] + "."}{" "}
                  {q.explanation}
                </p>
              )}
            </article>
          ))}
          {!round.answers && <Button disabled={busy}>Submit answers</Button>}
          <Button
            secondary
            disabled={busy}
            type="button"
            onClick={() => set(undefined)}
          >
            New quiz
          </Button>
        </form>
      )}
      <h3>Results history</h3>
      {!attempts.length && <p>Your completed quizzes will appear here.</p>}
      {attempts.map((a) => (
        <button
          className="row w-full justify-between"
          disabled={busy}
          key={a.id}
          onClick={() =>
            run(async () => {
              const record = await result(
                db()
                  .from("attempts")
                  .select("owner_id,review")
                  .eq("owner_id", ownerId)
                  .eq("id", a.id)
                  .single(),
              );
              set(owned(record!, ownerId).review);
              window.scrollTo(0, 0);
            })
          }
        >
          {a.subject} · {a.difficulty} ·{" "}
          {new Date(a.created_at).toLocaleDateString()}
          <strong>{a.score}/5 →</strong>
        </button>
      ))}
    </>
  );
}
