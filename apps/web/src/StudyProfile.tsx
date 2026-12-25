import { useState } from "react";
import { profile, type Profile } from "../../../packages/shared";
import { Button } from "./components/ui/button";
import { db, result, type Props } from "./db";

const labels = {
  name: "Name",
  course: "Course",
  university: "University",
  semester: "Semester",
} satisfies Record<keyof Profile, string>;
const keys = Object.keys(labels) as (keyof Profile)[];

export default function StudyProfile({
  ownerId,
  student,
  busy,
  run,
  onCreated,
}: Pick<Props, "run" | "busy"> & {
  ownerId: string;
  student?: Profile | null;
  onCreated: () => void;
}) {
  // Never reuse browser form names, a previous student's inputs or a saved draft.
  const [formId] = useState(() => crypto.randomUUID());
  const [values, setValues] = useState(() =>
    Object.fromEntries(keys.map((k) => [k, String(student?.[k] ?? "")])),
  );
  const [review, setReview] = useState<Profile | null>(null);
  const [issue, setIssue] = useState("");
  const ready = keys.every((k) => values[k].trim().length > 0);

  function save(details: Profile) {
    run(async () => {
      const { data: account, error } = await db().auth.getUser();
      if (error || account.user?.id !== ownerId)
        throw Error("Your account changed. Reload and try again.");
      const table = db().from("profiles");
      if (student) {
        await result(
          table
            .update(details)
            .eq("owner_id", ownerId)
            .select("owner_id")
            .single(),
        );
      } else {
        // A stale onboarding tab must never overwrite an existing profile.
        await result(
          table.insert({
            ...details,
            owner_id: ownerId,
            // The original database requires these legacy columns on insert.
            // Never overwrite a returning learner's stored preferences.
            subjects: ["General"],
            goals: "",
          }),
        );
        onCreated();
      }
    }, "Profile saved.");
  }
  if (review)
    return (
      <section className="panel grid gap-5">
        <h3>Review your study details</h3>
        <dl className="grid gap-4 sm:grid-cols-2">
          {keys.map((k) => (
            <div key={k} className="min-w-0">
              <dt className="text-sm text-slate-400">{labels[k]}</dt>
              <dd className="break-words">{review[k]}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap gap-3">
          <Button secondary disabled={busy} onClick={() => setReview(null)}>
            Edit details
          </Button>
          <Button disabled={busy} onClick={() => save(review)}>
            Confirm and open dashboard
          </Button>
        </div>
      </section>
    );
  return (
    <form
      autoComplete="off"
      className="panel grid gap-5 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (busy || !ready) return;
        const parsed = profile.safeParse(values);
        if (!parsed.success) {
          setIssue("Enter a value of up to 250 characters in each field.");
          return;
        }
        if (student) save(parsed.data);
        else setReview(parsed.data);
      }}
    >
      {keys.map((k, i) => (
        <label key={k}>
          {labels[k]}
          <input
            name={formId + "-" + i}
            autoComplete="off"
            required
            disabled={busy}
            maxLength={250}
            type="text"
            value={values[k]}
            onChange={(e) => {
              setValues({ ...values, [k]: e.currentTarget.value });
              setIssue("");
            }}
          />
        </label>
      ))}
      {issue && (
        <p role="alert" className="sm:col-span-2">
          {issue}
        </p>
      )}
      <Button className="sm:col-span-2" disabled={busy || !ready}>
        {student ? "Save changes" : "Review details"}
      </Button>
    </form>
  );
}
