import { day, extension } from "../../../packages/shared";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "./components/ui/button";
import { post, saveStudy, type Props } from "./db";
import { materialSchema } from "../../../packages/shared/learning";
const tabs = ["Notes", "Flashcards", "Mind map", "Questions", "Revision sheet"];
export default function Materials({
  data,
  busy,
  run,
  id,
}: { id: string } & Props) {
  const [tab, select] = useState(tabs[0]),
    [index, next] = useState(0),
    [flip, turn] = useState(false);
  const source = data.docs.find((d) => d.id === id);
  const kit = materialSchema.safeParse(
    data.records.find((r) => r.kind === "material" && r.label === id)?.payload,
  ).data;
  const card = kit?.cards[index];
  if (!source) return <Link to="/app/library">Return to library</Link>;
  function flipCard() {
    if (flip) {
      turn(false);
      return;
    }
    if (!card || busy) return;
    run(async () => {
      await saveStudy(data.ownerId, "card", crypto.randomUUID(), {
        source: id,
        front: card.front.slice(0, 220),
        date: day(),
      });
      turn(true);
    });
  }
  const unit = extension(source.name) === "pdf" ? "page" : "section";
  return (
    <div className="study-kit">
      <Link to="/app/library">← Library</Link>
      <h2>{kit?.title || source.name}</h2>
      <p className="mb-5">
        {source.subject && source.subject + " · "}
        {source.name}
      </p>
      <div className="flex flex-wrap gap-3 mb-6">
        <Button
          disabled={busy}
          onClick={() =>
            run(async () => {
              const pack = materialSchema.parse(
                await (
                  await post(data.ownerId, "materials", { doc: id })
                ).json(),
              );
              await saveStudy(data.ownerId, "material", id, pack);
              next(0);
              turn(false);
              select(tabs[0]);
            })
          }
        >
          {busy
            ? "Generating…"
            : kit
              ? "Regenerate study kit"
              : "Generate study kit"}
        </Button>
        <Button secondary asChild>
          <Link to={"/app/tutor?doc=" + id}>Ask tutor</Link>
        </Button>
        <Button secondary asChild>
          <Link to={"/app/learn?tab=exam&doc=" + id}>Create practice exam</Link>
        </Button>
      </div>
      {!kit ? (
        <article>
          <h3>Study from this document</h3>
          <p>
            Generate chapter notes, flashcards, a mind map, important questions
            and a printable revision sheet using up to eight sections sampled
            from the document.
          </p>
        </article>
      ) : (
        <>
          <div className="study-tabs">
            {tabs.map((name) => (
              <button
                className={tab === name ? "activeItem" : ""}
                key={name}
                onClick={() => select(name)}
              >
                {name}
              </button>
            ))}
          </div>
          {tab === tabs[0] &&
            kit.chapters.map((c, i) => (
              <article className="mb-4" key={i}>
                <small>
                  {unit.toUpperCase()}S · {c.pages.join(", ")}
                </small>
                <h3>{c.heading}</h3>
                <p className="whitespace-pre-wrap">{c.notes}</p>
              </article>
            ))}
          {tab === tabs[1] && card && (
            <div className="exercise text-center">
              <small>
                CARD {index + 1} / {kit.cards.length} · {unit.toUpperCase()}{" "}
                {card.page}
              </small>
              <button
                className="my-5 min-h-44 text-xl w-full"
                disabled={busy}
                onClick={flipCard}
              >
                {flip ? card.back : card.front}
              </button>
              <div className="flex justify-center flex-wrap gap-2">
                <Button
                  secondary
                  disabled={!index}
                  onClick={() => {
                    next(index - 1);
                    turn(false);
                  }}
                >
                  Previous
                </Button>
                <Button disabled={busy} onClick={flipCard}>
                  {flip ? "Show question" : "Show answer"}
                </Button>
                <Button
                  secondary
                  onClick={() => {
                    next((index + 1) % kit.cards.length);
                    turn(false);
                  }}
                >
                  {index === kit.cards.length - 1 ? "Restart" : "Next card"}
                </Button>
              </div>
            </div>
          )}
          {tab === tabs[2] && (
            <section className="mindmap">
              <h3>{kit.title}</h3>
              <div className="cards">
                {kit.branches.map((b, i) => (
                  <article key={i}>
                    <h3>{b.name}</h3>
                    {b.ideas.map((x, j) => (
                      <p key={j}>{x}</p>
                    ))}
                  </article>
                ))}
              </div>
            </section>
          )}
          {tab === tabs[3] &&
            kit.questions.map((q, i) => (
              <details key={i}>
                <summary>{q.question}</summary>
                <p>
                  {q.answer} · {unit} {q.page}
                </p>
              </details>
            ))}
          {tab === tabs[4] && (
            <article>
              <h3>Revision sheet</h3>
              {kit.revision.map((x, i) => (
                <p className="row" key={i}>
                  {i + 1}. {x}
                </p>
              ))}
              <Button secondary onClick={() => window.print()}>
                Print or save PDF
              </Button>
            </article>
          )}
        </>
      )}
    </div>
  );
}
