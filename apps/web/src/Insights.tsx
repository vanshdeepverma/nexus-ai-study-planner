import { domainFor } from "../../../packages/shared/workspace";
import Achievements from "./Achievements";
import Lab from "./Lab";
import Exams from "./Exam";
import { Link, useSearchParams } from "react-router-dom";
import { evidence, insights } from "../../../packages/shared/learning";
import type { Data, Props } from "./db";
import { Button } from "./components/ui/button";
export function TopicReport({ data }: { data: Data }) {
  const topics = insights(evidence(data.attempts, data.records));
  return (
    <>
      <small>LEARNING INSIGHTS</small>
      <h2>Where to focus</h2>
      {!topics.length ? (
        <article>
          <h3>Start with a quiz</h3>
          <p>Complete a quiz to see which topics need practice.</p>
          <Button asChild className="mt-4">
            <Link to="/app/quiz">Take a quiz</Link>
          </Button>
        </article>
      ) : (
        <>
          <p className="mb-5">
            Lowest accuracy first, based on all graded answers including
            retakes. One assessment is an early signal.
          </p>
          <div className="grid gap-4">
            {topics.map((t) => (
              <article key={t.id}>
                <div className="flex justify-between gap-4">
                  <div>
                    <small>
                      {t.subject} · {t.count}{" "}
                      {t.count === 1 ? "ASSESSMENT" : "ASSESSMENTS"}
                    </small>
                    <h3>{t.topic}</h3>
                  </div>
                  <strong className="text-3xl text-cyan-300">
                    {t.percent}%
                  </strong>
                </div>
                <progress value={t.hits} max={t.total} />
                <p>
                  {t.hits} of {t.total} correct ·{" "}
                  {t.errors.length
                    ? t.percent < 70
                      ? "Prioritize this topic"
                      : "Review missed questions"
                    : "All correct"}
                </p>
                {t.errors.length > 0 && (
                  <details>
                    <summary>Missed questions ({t.errors.length})</summary>
                    {t.errors.map((x) => (
                      <div key={x.key} className="mt-4">
                        <b>{x.question}</b>
                        <p>
                          {x.choices[x.correct]} · {x.explanation}
                        </p>
                      </div>
                    ))}
                  </details>
                )}
                <div className="flex flex-wrap gap-3 mt-4">
                  <Button asChild>
                    <Link
                      to={
                        "/app/quiz?" +
                        new URLSearchParams({ subject: t.subject })
                      }
                      state={{ ownerId: data.ownerId, topic: t.topic }}
                    >
                      Practice topic
                    </Link>
                  </Button>
                  <Button secondary asChild>
                    <Link
                      to={
                        "/app/tutor?" +
                        new URLSearchParams({ subject: t.subject })
                      }
                      state={{
                        ownerId: data.ownerId,
                        question:
                          "Help me understand " +
                          t.topic +
                          ". " +
                          (t.errors[0]?.question ??
                            "Give me a harder example."),
                      }}
                    >
                      Ask tutor
                    </Link>
                  </Button>
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </>
  );
}
import Recall from "./Recall";
import Roadmap from "./Roadmap";
const sections = [
  ["focus", "Weak topics"],
  ["plan", "Roadmap"],
  ["review", "Review"],
  ["exam", "Exams"],
  ["lab", "Code exercises"],
  ["xp", "Progress"],
];
export default function Insights(props: Props) {
  const [params] = useSearchParams(),
    tab = params.get("tab") || "focus";
  const { data } = props;
  const domain = domainFor(data.student.course, data.records, data.subjects);
  const technical = ["Computing", "Engineering"].includes(domain);
  const focus = {
    Computing: "Coding exercise",
    Engineering: "Numerical problem",
    Management: "Business case study",
    "Life sciences": "Concept diagram and case study",
    General: "Descriptive questions",
    Auto: "Subject practice",
  }[domain];
  return (
    <>
      <div className="study-tabs">
        {sections
          .filter(([s]) => s !== "lab" || technical || tab === "lab")
          .map(([id, name]) => (
            <Link
              key={id}
              className={id === tab ? "activeItem" : ""}
              to={"/app/learn?tab=" + id}
            >
              {name}
            </Link>
          ))}
      </div>
      {tab === "xp" ? (
        <Achievements {...props} />
      ) : tab === "lab" ? (
        <Lab {...props} />
      ) : tab === "exam" ? (
        <Exams {...props} />
      ) : tab === "review" ? (
        <Recall {...props} />
      ) : tab === "plan" ? (
        <Roadmap {...props} />
      ) : (
        <>
          <article className="mb-5">
            <small>{domain} practice</small>
            <h3>{focus}</h3>
            <div className="flex gap-4 flex-wrap">
              <Link
                to="/app/tutor"
                state={{
                  ownerId: data.ownerId,
                  question:
                    "Give me a " +
                    focus +
                    " for " +
                    data.student.course +
                    " and guide me through it.",
                }}
              >
                Practice with Tutor →
              </Link>
              <Link to="/app/quiz?custom=1">Custom assessment →</Link>
              {!technical && (
                <Link to="/app/profile">Change practice focus</Link>
              )}
            </div>
          </article>
          <TopicReport data={props.data} />
        </>
      )}
    </>
  );
}
