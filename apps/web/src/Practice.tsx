import { useState } from "react";
import { ArrowRight, Check, RotateCcw, X } from "lucide-react";
import { Button } from "./components/ui/button";
import { Link } from "react-router-dom";
import type { Quiz } from "../../../packages/shared";
type Question = Quiz["questions"][number];
const samples: Question[] = [
  {
    question: "Which data structure works like a line at a café?",
    choices: ["Stack", "Queue", "Tree", "Set"],
    correct: 1,
    explanation:
      "A queue serves the first person who arrives first. Programmers call this first in, first out (FIFO).",
  },
  {
    question:
      "You double the speed of a car. What happens to its kinetic energy?",
    choices: ["It doubles", "It triples", "It quadruples", "It stays the same"],
    correct: 2,
    explanation:
      "Kinetic energy is proportional to speed squared. Two times the speed means four times the energy for the same mass.",
  },
  {
    question: "Which study habit practices active recall?",
    choices: [
      "Reading again",
      "Highlighting text",
      "Copying a page",
      "Answering from memory",
    ],
    correct: 3,
    explanation:
      "Retrieving an idea without looking at your notes helps you see which parts you still need to practice.",
  },
];
export function Practice({
  items = samples,
  home = false,
}: {
  items?: Question[];
  home?: boolean;
}) {
  const [index, next] = useState(0),
    [pick, answer] = useState<number>(),
    [points, score] = useState(0);
  const q = items[index],
    done = !q,
    answered = pick !== undefined;
  return (
    <div className="exercise">
      <div className="flex justify-between">
        <small>{home ? "QUICK PRACTICE" : "REVIEW SESSION"}</small>
        <span>
          {Math.min(index + 1, items.length)} / {items.length}
        </span>
      </div>
      <div className="flex gap-2 my-4">
        {items.map((_, i) => (
          <i
            key={i}
            className={
              "h-1 rounded grow " +
              (i <= index ? "bg-violet-400" : "bg-white/10")
            }
          />
        ))}
      </div>
      {done ? (
        <>
          <h3>
            {points} of {items.length} correct
          </h3>
          <p>
            {points === items.length
              ? "You got every question right."
              : "Take another pass while the explanations are fresh."}
          </p>
          <div className="mt-5 flex gap-3 flex-wrap">
            <Button
              secondary
              onClick={() => {
                score(0);
                next(0);
                answer(undefined);
              }}
            >
              <RotateCcw size={16} />
              Try again
            </Button>
            <Button asChild>
              <Link to={home ? "/signup" : "/app/quiz"}>
                {home ? "Start learning" : "New quiz"} <ArrowRight size={16} />
              </Link>
            </Button>
          </div>
        </>
      ) : (
        <>
          <h3>{q.question}</h3>
          <div className="grid sm:grid-cols-2 gap-3 my-5">
            {q.choices.map((c, i) => (
              <button
                key={i}
                disabled={answered}
                className={
                  answered && i === q.correct
                    ? "right"
                    : i === pick
                      ? "wrong"
                      : ""
                }
                onClick={() => {
                  answer(i);
                  if (i === q.correct) score((v) => v + 1);
                }}
              >
                <b>
                  {answered && i === q.correct ? (
                    <Check size={16} />
                  ) : i === pick ? (
                    <X size={16} />
                  ) : (
                    String.fromCharCode(i + 65)
                  )}
                </b>
                <span>{c}</span>
              </button>
            ))}
          </div>
          {answered && (
            <div role="status">
              <p>
                <strong>
                  {pick === q.correct
                    ? "Correct! "
                    : "The answer is " + q.choices[q.correct] + ". "}
                </strong>
                {q.explanation}
              </p>
              <Button
                className="mt-4"
                onClick={() => {
                  answer(undefined);
                  next(index + 1);
                }}
              >
                {index + 1 === items.length ? "See results" : "Next question"}
                <ArrowRight size={16} />
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
