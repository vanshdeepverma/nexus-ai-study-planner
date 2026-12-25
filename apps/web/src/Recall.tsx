import { useState } from "react";
import {
  advance,
  evidence,
  recallQueue,
} from "../../../packages/shared/learning";
import { day } from "../../../packages/shared";
import { saveStudy, type Props } from "./db";
import { Button } from "./components/ui/button";
import { Link } from "react-router-dom";
export default function Recall({ data, busy, run }: Props) {
  const queue = recallQueue(
    evidence(data.attempts, data.records),
    data.records,
  );
  const due = queue.filter((x) => x.state.due <= day());
  const [pick, set] = useState<{ key: string; choice: number }>();
  const [shown, reveal] = useState("");
  const first = due[0],
    item = first?.item,
    answered = item && pick?.key === item.key;
  const next = answered
    ? advance(first.state, pick.choice === item.correct)
    : null;
  return (
    <>
      <small>SPACED REPETITION</small>
      <h2>{due.length ? due.length + " due today" : "No reviews due"}</h2>
      {first ? (
        <div className="exercise">
          <small>
            {item.subject} · {item.topic}
          </small>
          <h3>{item.question}</h3>
          <div className="grid gap-3 my-5">
            {item.selfReview ? (
              <>
                {shown === item.key ? (
                  <>
                    <p>{item.choices[0]}</p>
                    <Button
                      disabled={answered || busy}
                      onClick={() => set({ key: item.key, choice: 0 })}
                    >
                      I remembered
                    </Button>
                    <Button
                      secondary
                      disabled={answered || busy}
                      onClick={() => set({ key: item.key, choice: -1 })}
                    >
                      Review again
                    </Button>
                  </>
                ) : (
                  <Button onClick={() => reveal(item.key)}>
                    Reveal answer
                  </Button>
                )}
              </>
            ) : (
              item.choices.map((c, i) => (
                <button
                  key={i}
                  disabled={answered || busy}
                  className={
                    answered
                      ? i === item.correct
                        ? "right"
                        : pick.choice === i
                          ? "wrong"
                          : ""
                      : ""
                  }
                  onClick={() => set({ key: item.key, choice: i })}
                >
                  <b>{String.fromCharCode(65 + i)}</b>
                  <span>{c}</span>
                </button>
              ))
            )}
          </div>
          {next && (
            <>
              <p>
                <strong>
                  {pick?.choice === item.correct
                    ? "Correct. "
                    : "Answer · " + item.choices[item.correct] + ". "}
                </strong>
                {item.explanation}
              </p>
              <p className="mt-3">Next review · {next.due}</p>
              <Button
                className="mt-4"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await saveStudy(data.ownerId, "recall", item.key, next);
                    set(undefined);
                  })
                }
              >
                Save and continue
              </Button>
            </>
          )}
        </div>
      ) : (
        <article>
          <p>
            {queue.length
              ? "Your next review is on " + queue[0].state.due + "."
              : "Take a quiz to start your review schedule."}
          </p>
          <Button className="mt-4" asChild>
            <Link to="/app/quiz">Practice quizzes</Link>
          </Button>
        </article>
      )}
      <h3>Coming up</h3>
      {queue
        .filter((x) => x.state.due > day())
        .slice(0, 6)
        .map(({ item, state }) => (
          <div className="row justify-between" key={item.key}>
            <span>
              {item.subject} · {item.question}
            </span>
            <time className="shrink-0">{state.due}</time>
          </div>
        ))}
      <p className="mt-5 text-sm">
        Missed questions start today. Correct answers return after three days.
        Successful reviews extend the interval up to 30 days. A miss brings the
        question back tomorrow.
      </p>
    </>
  );
}
