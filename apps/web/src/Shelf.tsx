import { read, resource } from "../../../packages/shared/workspace";
import { removeStudy, type Props } from "./db";
import { Link } from "react-router-dom";
export default function Shelf({
  data,
  busy,
  run,
  area = "Library",
}: Props & { area?: string }) {
  const items = read(data.records, "resource", resource).filter(
    ({ value: v }) => area === "Library" || destination(v.type) === area,
  );
  if (!items.length) return null;
  return (
    <section className="panel grid gap-3 my-5">
      <h3>Saved from Tutor</h3>
      {items.map(({ value: v, label }) => (
        <details key={label}>
          <summary>
            {v.type} · {v.title}
          </summary>
          <article className="whitespace-pre-wrap break-words my-4">
            {v.body}
          </article>
          <div className="flex gap-5">
            <Link to={"/app/tutor?thread=" + v.thread}>Open chat</Link>
            <button
              disabled={busy}
              onClick={() => {
                if (confirm("Remove this saved copy?"))
                  run(() => removeStudy(data.ownerId, "resource", label));
              }}
            >
              Remove
            </button>
          </div>
        </details>
      ))}
    </section>
  );
}
export function destination(type: string) {
  return type === "Coding exercise"
    ? "Lab"
    : /questions|MCQs|test/i.test(type)
      ? "Practice"
      : "Library";
}
