import { useId, type ComponentProps } from "react";

// Suggestions come from this learner's work. Typing a new subject always works.
export default function SubjectField({
  suggestions,
  ...props
}: { suggestions: string[] } & ComponentProps<"input">) {
  const id = useId();
  return (
    <label>
      {props.required ? "Subject" : "Subject (optional)"}
      <input
        autoComplete="off"
        name="subject"
        maxLength={250}
        pattern={props.required ? ".*\\S.*" : undefined}
        list={id}
        placeholder="e.g. Physics"
        {...props}
      />
      <datalist id={id}>
        {suggestions.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
    </label>
  );
}
