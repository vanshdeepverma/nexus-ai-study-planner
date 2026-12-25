import ScriptWorker from "./script.worker?worker";
import { read, submission } from "../../../packages/shared/workspace";
import { useState, useEffect, useRef } from "react";
import type { JavaRuntime } from "@live-codes/java-wasm";
import { Button } from "./components/ui/button";
import { saveStudy, type Props } from "./db";
import { Link } from "react-router-dom";
const exercises = [
  {
    name: "Playground",
    body: 'public class Main {\n    public static void main(String[] args) {\n        System.out.println("Hello, Java!");\n    }\n}',
    expected: "",
  },
  {
    name: "Count vowels",
    body: `public class Main {
    // Count English vowels, ignoring case.
    static int count(String s) {
        return 0; // replace this
    }
    public static void main(String[] args) {
        for (String s : new String[]{"Java","OOP","sky",""})
            System.out.println(count(s));
    }
}`,
    expected: "2\n2\n0\n0",
  },
  {
    name: "Sum of even numbers",
    body: `public class Main {
    static int sum(int[] numbers) {
        return 0; // add only even values
    }
    public static void main(String[] args) {
        System.out.println(sum(new int[]{1,2,3,4}));
        System.out.println(sum(new int[]{-4,3,2}));
        System.out.println(sum(new int[]{}));
    }
}`,
    expected: "6\n-2\n0",
  },
];
async function loadRuntime() {
  if (!window.JavaWasm)
    await new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "/java/java-wasm.iife.js";
      script.onload = () => resolve();
      script.onerror = () => reject(Error("Java compiler could not load"));
      document.head.append(script);
    });
  return window.JavaWasm.createRuntime({ baseUrl: location.origin + "/java/" });
}
import Shelf from "./Shelf";
export default function Lab(props: Props) {
  const [index, choose] = useState(0),
    [language, setLanguage] = useState("Java");
  const history = read(props.data.records, "submission", submission).filter(
    (s) => s.value.language === language,
  );
  return (
    <>
      <small>CODING LAB</small>
      <h2>Coding Lab</h2>
      <div className="grid sm:grid-cols-2 gap-3 mb-3">
        <label>
          Language
          <select
            aria-label="Language"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
          >
            {["Java", "JavaScript", "TypeScript"].map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </label>
        <Button asChild secondary className="self-end">
          <Link
            to="/app/tutor"
            state={{
              ownerId: props.data.ownerId,
              mode: "Coding Mentor",
              question:
                "Create a " +
                language +
                " coding exercise with test cases and no solution.",
            }}
          >
            Generate exercise
          </Link>
        </Button>
      </div>
      <Shelf {...props} area="Lab" />
      <label>
        Exercise
        <select value={index} onChange={(e) => choose(Number(e.target.value))}>
          {exercises.map((x, i) => (
            <option key={x.name} value={i}>
              {x.name}
            </option>
          ))}
        </select>
      </label>
      <Editor
        key={language + index}
        index={index}
        language={language}
        {...props}
      />
      <h3 className="mt-6">Previous submissions</h3>
      {!history.length && (
        <p>Run a program to save its input, source and result.</p>
      )}
      {history.map(({ value: v, id, created_at }) => (
        <details key={id} className="panel mt-3">
          <summary>
            {v.exercise} · {new Date(created_at).toLocaleString()}
          </summary>
          <pre className="overflow-auto">{v.source}</pre>
          <p>Input · {v.input || "None"}</p>
          <pre className="overflow-auto">{v.output}</pre>
        </details>
      ))}
    </>
  );
}
function Editor({
  index,
  language,
  run,
  busy,
  data,
}: Props & { index: number; language: string }) {
  const java = language === "Java";
  const starter = [
    'console.log("Hello, "+(readline()||"world")+"!");',
    "function count(s" +
      (language === "TypeScript" ? ": string" : "") +
      ') {return 0;}\nfor(const word of ["Java","OOP","sky",""]) console.log(count(word));',
    "function sum(nums" +
      (language === "TypeScript" ? ": number[]" : "") +
      ") {return 0;}\nfor(const nums of [[1,2,3,4],[-4,3,2],[]]) console.log(sum(nums));",
  ];
  const challenge = java
    ? exercises[index]
    : {
        ...exercises[index],
        name: language + " · " + exercises[index].name,
        body: starter[index],
      };
  const draft = data.records.find(
    (x) => x.kind === "code" && x.label === challenge.name,
  )?.payload as { source?: string; solved?: boolean } | undefined;
  const [source, write] = useState(draft?.source ?? challenge.body),
    [stdin, feed] = useState(""),
    [out, show] = useState(""),
    [running, start] = useState(false),
    [passed, pass] = useState(false);
  const worker = useRef<JavaRuntime | null>(null);
  const active = useRef(true),
    script = useRef<Worker | null>(null);
  const [status, setStatus] = useState("Ready");
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      worker.current?.destroy();
      script.current?.terminate();
    };
  }, []);
  function runScript() {
    return new Promise<{
      ok: boolean;
      output: string;
      error?: string;
      stdout?: string;
      stderr?: string;
    }>((resolve, reject) => {
      const w = (script.current = new ScriptWorker());
      const timer = setTimeout(() => {
        w.terminate();
        reject(Error("Time limit reached."));
      }, 8000);
      w.onmessage = (e) => {
        clearTimeout(timer);
        w.terminate();
        resolve({ ...e.data, error: e.data.output });
      };
      w.onerror = () => {
        clearTimeout(timer);
        w.terminate();
        reject(Error("Script runtime unavailable."));
      };
      w.postMessage({ source, stdin, language });
    });
  }
  async function execute() {
    start(true);
    pass(false);
    setStatus("Running");
    show("Loading " + language + "…");
    let final = "",
      matched = false;
    async function runJava() {
      const runtime = (worker.current ??= await loadRuntime());
      if (!active.current) {
        runtime.destroy();
        throw Error("Stopped");
      }
      show("Compiling Main.java…");
      return runtime.run(source, { input: stdin });
    }

    let timeout;
    try {
      const result = await Promise.race([
        java ? runJava() : runScript(),
        new Promise<never>((_, reject) => {
          timeout = setTimeout(() => {
            worker.current?.destroy();
            worker.current = null;
            reject(Error("Execution exceeded 30 seconds. Check your loops."));
          }, 30000);
        }),
      ]);
      const text = result.stdout || result.output || "";
      const ok =
        result.ok &&
        !!challenge.expected &&
        text.trim().replaceAll("\r", "") === challenge.expected;
      matched = ok;
      pass(ok);
      setStatus(result.ok ? "Finished" : "Compilation or runtime error");
      final = (
        (result.ok
          ? text
          : result.error || result.stderr || "Compilation failed") ||
        "Finished with no output."
      ).slice(0, 5000);
    } catch (e) {
      setStatus("Execution failed");
      final = String(e).slice(0, 5000);
    } finally {
      clearTimeout(timeout);
      if (active.current) {
        show(final);
        await run(() =>
          saveStudy(data.ownerId, "submission", crypto.randomUUID(), {
            language,
            source,
            input: stdin,
            output: final,
            exercise: challenge.name,
            passed: matched,
          }),
        );
        start(false);
      }
    }
  }
  return (
    <div className="panel grid gap-4 mt-4">
      <label>
        {java ? "Main.java" : language === "JavaScript" ? "main.js" : "main.ts"}
        <textarea
          spellCheck={false}
          rows={13}
          disabled={running}
          className="font-mono"
          value={source}
          maxLength={12000}
          onChange={(e) => {
            write(e.target.value);
            pass(false);
            show("");
          }}
        />
      </label>
      <label>
        Standard input
        <textarea
          rows={2}
          disabled={running}
          maxLength={4096}
          value={stdin}
          onChange={(e) => feed(e.target.value)}
        />
      </label>
      <div className="flex flex-wrap gap-3">
        <Button
          disabled={busy || running || !source.trim() || source.length > 12000}
          onClick={execute}
        >
          {running ? "Running…" : "Run " + language}
        </Button>
        <Button
          disabled={busy || running}
          secondary
          onClick={() =>
            run(
              () =>
                saveStudy(data.ownerId, "code", challenge.name, {
                  source,
                  solved: passed || !!draft?.solved,
                }),
              language + " work saved.",
            )
          }
        >
          Save work
        </Button>
        <Button asChild secondary>
          <Link
            to="/app/tutor"
            state={{
              ownerId: data.ownerId,
              language,
              code: source,
              output: out,
            }}
          >
            Debug with tutor
          </Link>
        </Button>
      </div>
      <Button asChild secondary>
        <Link
          to="/app/tutor"
          state={{
            ownerId: data.ownerId,
            language,
            code: source,
            output: out,
            intent: "Explain",
          }}
        >
          Explain code
        </Link>
      </Button>
      <small role="status">{status}</small>
      {challenge.expected && (
        <p>
          Expected lines · {challenge.expected.split("\n").join(" / ")}{" "}
          {draft?.solved ? "· Previously solved" : ""}
        </p>
      )}
      {out && (
        <pre
          aria-live="polite"
          className="bg-black/30 p-4 rounded-xl whitespace-pre-wrap break-all"
        >
          {out}
          {passed
            ? "\n✓ Output matches. Save work to record your progress."
            : ""}
        </pre>
      )}
      <p>
        Runs save code, input and output to your account.{" "}
        {java
          ? "Use a Main class. Java runs in a browser worker with a limited standard library."
          : "Use console.log, stdin or readline(). The isolated VM allows 16 MB and 2 seconds. TypeScript runs with type annotations removed."}{" "}
        Output checks cover the examples shown.
      </p>
    </div>
  );
}
