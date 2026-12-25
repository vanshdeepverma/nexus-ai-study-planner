import { useSearchParams, useLocation } from "react-router-dom";
import { useState, useRef, useEffect } from "react";
import ReactMarkdown from "react-markdown";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import hljs from "highlight.js/lib/common";
import "highlight.js/styles/github-dark.css";
import { db, result, accountToken, saveStudy } from "./db";
import {
  read,
  academics,
  syllabi,
  chat as meta,
  resourceTypes,
} from "../../../packages/shared/workspace";
import { evidence, insights } from "../../../packages/shared/learning";
import { destination } from "./Shelf";
function Markdown({ children }: { children: string }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkMath]}
      rehypePlugins={[
        [rehypeKatex, { trust: false, maxSize: 10, maxExpand: 500 }],
      ]}
      components={{
        code: ({ className, children }) => {
          const language = className?.split("language-")[1] || "";
          return language && hljs.getLanguage(language) ? (
            <code
              className="hljs"
              dangerouslySetInnerHTML={{
                __html: hljs.highlight(String(children), {
                  language,
                  ignoreIllegals: true,
                }).value,
              }}
            />
          ) : (
            <code>{children}</code>
          );
        },
        img: ({ alt }) => <span>{alt}</span>,
      }}
    >
      {children}
    </ReactMarkdown>
  );
}
import { Button } from "./components/ui/button";
import { post, consume, CapacityError, type Props } from "./db";
import DocumentUpload from "./DocumentUpload";
import { DeviceSetup, readPassages, localAnswer } from "./DeviceTutor";
import { cloudEnabled, hostedTutor } from "./deviceAssets";
import type { DeviceModel } from "./deviceModel";
import type { Passage } from "../../../packages/shared/passages";
import { Paperclip } from "lucide-react";
import { general, modes } from "../../../packages/shared";
export default function Tutor(props: Props) {
  const {
    data: {
      turns,
      docs: allDocs,
      ownerId,
      subjects,
      student,
      records,
      attempts,
    },
    run,
    busy,
  } = props;
  const docs = allDocs.filter((d) => !d.status || d.status === "ready");
  const [params, setParams] = useSearchParams();
  const route = useLocation();
  const state = route.state?.ownerId === ownerId ? route.state : null;
  const requested = params.get("thread");
  const [topic, setTopic] = useState(() =>
    state?.code
      ? state.language || "Java"
      : (subjects.find((s) => s === params.get("subject")) ?? general),
  );
  const titles = read(records, "chat", meta);
  const prefs = academics(records);
  const [filter, search] = useState(""),
    [personal, personalize] = useState(!hostedTutor && Boolean(state?.topicId));
  const [includeHistory, setIncludeHistory] = useState(!requested);
  const [material, pick] = useState<string>(state?.material || "");
  const ctrl = useRef<AbortController | null>(null);
  const [pending, ask] = useState("");
  useEffect(() => () => ctrl.current?.abort(), []);
  const [attach, setAttach] = useState(false);
  const [doc, setDoc] = useState(
    () =>
      docs.find(
        (d) =>
          d.id ===
          (params.get("doc") ||
            titles.find((t) => t.label === requested)?.value.doc),
      )?.id ?? "",
  );
  const [engine, setEngine] = useState(() =>
    hostedTutor
      ? "cloud"
      : !cloudEnabled ||
          sessionStorage.getItem("nexus:tutor:" + ownerId) === "device"
        ? "device"
        : "cloud",
  );
  const [device, setDevice] = useState<DeviceModel | null>(null);
  const [matches, setMatches] = useState<Passage[] | null>(null);
  const [capacity, showCapacity] = useState(false);

  const canAsk =
    (engine === "cloud" ||
      (engine === "device" ? Boolean(device) : Boolean(doc))) &&
    !busy &&
    !attach &&
    (!doc || docs.some((d) => d.id === doc));
  function switchChat(next: string) {
    setParams(turns.some((t) => t.thread === next) ? { thread: next } : {}, {
      replace: true,
    });
    choose(next);
    setIncludeHistory(!turns.some((t) => t.thread === next));
    showCapacity(false);
    write("");
    show("");
    setAttach(false);
    setDoc(
      docs.find((d) => d.id === titles.find((t) => t.label === next)?.value.doc)
        ?.id || "",
    );
    pick("");
    personalize(false);
    setTopic(general);
    setUnit(titles.find((t) => t.label === next)?.value.topicId || "");
    setMode(turns.find((t) => t.thread === next)?.mode || "Direct answer");
  }
  const [thread, choose] = useState<string>(() =>
      requested && turns.some((t) => t.thread === requested)
        ? requested
        : crypto.randomUUID(),
    ),
    [draft, write] = useState(
      (state?.code
        ? (state.intent || "Help debug") +
          " this " +
          topic +
          " program. Output: " +
          String(state.output).slice(0, 600) +
          "\n" +
          state.code
        : state?.question || ""
      ).slice(0, 4000),
    ),
    [reply, show] = useState("");
  useEffect(() => {
    setMatches(null);
  }, [thread, doc, draft, engine]);
  const chat = turns.filter((t) => t.thread === thread).reverse();
  const title = (id: string) => titles.find((t) => t.label === id)?.value.title;
  const matching = new Set(
    turns
      .filter((t) =>
        [title(t.thread), t.answer, t.question]
          .join(" ")
          .toLowerCase()
          .includes(filter.trim().toLowerCase()),
      )
      .map((t) => t.thread),
  );
  const threads = Array.from(new Map(turns.map((t) => [t.thread, t])).values());
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [thread, reply, chat.length]);
  const [mode, setMode] = useState(
    chat.at(-1)?.mode ||
      state?.mode ||
      (state?.code ? "Coding Mentor" : "Direct answer"),
  );
  const outlines = syllabi(records);
  const [unit, setUnit] = useState<string>(
    state?.topicId ||
      titles.find((t) => t.label === thread)?.value.topicId ||
      "",
  );
  const selected = outlines
    .flatMap((s) => s.value.topics)
    .find((t) => t.id === unit);
  const context = {
    selected:
      hostedTutor && selected
        ? { subject: selected.subject, topic: selected.topic }
        : selected,
    profile: personal
      ? {
          course: student.course,
          semester: student.semester,
          degree: prefs.degree,
          preferences: prefs.preferences,
          goals: prefs.goals,
          recentQuizzes: attempts
            .slice(0, 4)
            .map((a) => [a.subject, a.score, 5]),
          review: insights(evidence(attempts, records))
            .slice(0, 5)
            .map((t) => [t.subject, t.topic, t.percent]),
        }
      : undefined,
  };
  function generate(replace?: string) {
    const q = replace ? chat.at(-1)!.question : draft.trim();
    if (!canAsk || !q || ctrl.current) return;
    const controller = new AbortController();
    const turnId = replace || crypto.randomUUID();
    ctrl.current = controller;
    ask(q);
    run(async () => {
      try {
        const input = {
          mode,
          thread,
          turnId,
          hosted: hostedTutor ? (true as const) : undefined,
          includeHistory: hostedTutor ? includeHistory : undefined,
          question: q,
          doc: doc || undefined,
          replace,
          subject:
            docs.find((d) => d.id === doc)?.subject ||
            selected?.subject ||
            topic,
          context: JSON.stringify(context)?.slice(0, 5000),
        };
        if (engine === "search") {
          setMatches(await readPassages(ownerId, doc, q, controller.signal));
          return;
        }
        if (engine === "device") {
          if (!device) throw Error("Start the model first.");
          await localAnswer(
            ownerId,
            device,
            input,
            chat,
            docs.find((d) => d.id === doc)?.name,
            controller.signal,
            (token) => show((v) => v + token),
          );
        } else {
          const response = await post(
            ownerId,
            "tutor",
            input,
            controller.signal,
          );
          showCapacity(false);
          try {
            await consume(response, (s) => show((v) => v + s));
          } catch (interruption) {
            // If the connection dropped after commit, reconcile this exact request.
            // A retry would cost a second model call and duplicate the answer.
            if (controller.signal.aborted || replace) throw interruption;
            await accountToken(ownerId);
            const { data: saved } = await db()
              .from("turns")
              .select("id,owner_id,thread,question")
              .eq("owner_id", ownerId)
              .eq("thread", thread)
              .eq("id", turnId)
              .maybeSingle();
            if (
              !saved ||
              saved.id !== turnId ||
              saved.thread !== thread ||
              saved.owner_id !== ownerId ||
              saved.question !== q
            )
              throw interruption;
          }
        }
      } catch (error) {
        if (error instanceof CapacityError) showCapacity(true);
        if (controller.signal.aborted) return;
        throw error;
      }
      if (!replace) write("");
      if (
        doc ||
        selected ||
        titles.some(
          (t) => t.label === thread && (t.value.doc || t.value.topicId),
        )
      )
        await saveStudy(ownerId, "chat", thread, {
          title: title(thread),
          doc: doc || undefined,
          topicId: selected?.id,
        });
    }).finally(() => {
      ask("");
      show("");
      ctrl.current = null;
    });
  }
  return (
    <>
      <small>LEARN</small>
      <h2>AI Tutor</h2>
      <div className="chat-layout grid lg:grid-cols-[245px_minmax(0,1fr)] gap-5">
        <div className="min-w-0 thread-panel">
          <Button
            disabled={busy}
            onClick={() => {
              switchChat(crypto.randomUUID());
            }}
          >
            ＋ New conversation
          </Button>
          <input
            className="mt-4"
            aria-label="Search conversations"
            placeholder="Search chats"
            type="search"
            value={filter}
            onChange={(e) => search(e.target.value)}
          />
          <div className="grid mt-4 max-h-32 lg:max-h-64 overflow-auto">
            {threads
              .filter((t) => matching.has(t.thread))
              .map((t) => (
                <button
                  disabled={busy}
                  className={
                    "p-3 text-left truncate rounded-xl text-sm " +
                    (t.thread === thread ? "activeItem" : "")
                  }
                  key={t.thread}
                  onClick={() => {
                    switchChat(t.thread);
                  }}
                >
                  {title(t.thread) || t.question}
                </button>
              ))}
          </div>
        </div>
        <div className="min-w-0">
          {chat.length > 0 && (
            <div className="flex flex-wrap gap-4 mb-4">
              <strong className="truncate flex-1">
                {title(thread) || chat[0].question}
              </strong>
              <button
                disabled={busy}
                onClick={() => {
                  const name = window
                    .prompt(
                      "Conversation name",
                      title(thread) || chat[0].question,
                    )
                    ?.trim();
                  if (name)
                    run(() =>
                      saveStudy(ownerId, "chat", thread, {
                        title: name.slice(0, 220),
                        doc: doc || undefined,
                        topicId: selected?.id,
                      }),
                    );
                }}
              >
                Rename
              </button>
              <button
                disabled={busy}
                onClick={() => {
                  if (confirm("Delete this entire conversation?"))
                    run(async () => {
                      await accountToken(ownerId);
                      await result(
                        db().rpc("delete_tutor_thread", { target: thread }),
                      );
                      switchChat(crypto.randomUUID());
                    });
                }}
              >
                Delete chat
              </button>
            </div>
          )}
          <form
            className="panel grid gap-5 min-w-0"
            onSubmit={(e) => {
              e.preventDefault();
              generate();
            }}
          >
            <div className="flex items-center gap-3 flex-wrap">
              <label className="flex items-center gap-3 text-sm">
                Answer with
                <select
                  aria-label="Answer with"
                  disabled={busy || attach}
                  value={engine}
                  onChange={(e) => {
                    setDevice(null);
                    setEngine(e.target.value);
                    sessionStorage.setItem(
                      "nexus:tutor:" + ownerId,
                      e.target.value === "device" ? "device" : "cloud",
                    );
                  }}
                >
                  {hostedTutor && <option value="cloud">Online tutor</option>}
                  {cloudEnabled && <option value="cloud">Cloud AI</option>}
                  {!hostedTutor && <option value="device">On-device AI</option>}
                  <option value="search">Search my notes</option>
                </select>
              </label>
              {engine === "cloud" && capacity && (
                <p role="status">
                  {hostedTutor
                    ? "Your draft is still here. Choose Search my notes to find passages without using AI."
                    : "Keep your question and switch to on-device AI or search your notes while the cloud is busy."}
                </p>
              )}
            </div>
            {hostedTutor && engine === "cloud" && (
              <div className="grid gap-2 text-sm">
                <details>
                  <summary className="cursor-pointer">
                    Cloudflare AI · Privacy and usage limits
                  </summary>
                  <p className="mt-2">
                    Cloudflare processes your question and selected context. You
                    can send up to 3 requests a minute and 10 a day while shared
                    capacity lasts. The daily allowance resets at midnight UTC.{" "}
                    <a
                      className="underline"
                      href="/privacy.html"
                      target="_blank"
                      rel="noreferrer"
                    >
                      Privacy policy
                    </a>
                  </p>
                </details>
                {chat.length > 0 && (
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={includeHistory}
                      disabled={busy}
                      onChange={(e) => setIncludeHistory(e.target.checked)}
                    />
                    Include up to two recent exchanges
                  </label>
                )}
              </div>
            )}
            {engine === "device" && (
              <DeviceSetup key={ownerId} onReady={setDevice} disabled={busy} />
            )}
            {engine === "search" && (
              <p>
                Choose a reference below and enter keywords to find passages.
                This uses no AI quota.
              </p>
            )}
            {!chat.length && engine !== "search" && (
              <h3>
                {doc
                  ? "Ask about your document"
                  : "What would you like to know?"}
              </h3>
            )}
            <div
              ref={log}
              className="conversation-log"
              role="log"
              aria-label="Conversation"
            >
              {chat.map((t) => (
                <div key={t.id} className="markdown">
                  <div className="bg-indigo-500/15 rounded-2xl px-4 py-3 mb-5 w-fit ml-auto whitespace-pre-wrap">
                    {t.question}
                  </div>
                  <small>
                    {t.subject === general ? "" : t.subject + " · "}
                    {t.mode}
                  </small>
                  <Markdown>{t.answer}</Markdown>
                  <div className="flex flex-wrap items-center gap-4 mt-4 text-sm">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        run(
                          () => navigator.clipboard.writeText(t.answer),
                          "Copied.",
                        )
                      }
                    >
                      Copy
                    </button>
                    {t === chat.at(-1) && canAsk && engine !== "search" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => generate(t.id)}
                      >
                        Regenerate
                      </button>
                    )}
                    <label>
                      Save as
                      <select
                        disabled={busy}
                        value=""
                        onChange={(e) => {
                          const type = e.target.value;
                          if (type)
                            run(
                              () =>
                                saveStudy(ownerId, "resource", t.id, {
                                  title: t.question.slice(0, 220),
                                  body: t.answer,
                                  type,
                                  thread,
                                  topicId: selected?.id,
                                }),
                              "Saved in " + destination(type) + ".",
                            );
                        }}
                      >
                        <option value="">Choose format</option>
                        {resourceTypes.map((r) => (
                          <option key={r}>{r}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>
              ))}
              {reply && (
                <div className="markdown">
                  <Markdown>{reply}</Markdown>
                </div>
              )}
            </div>
            {engine === "search" && matches && (
              <div className="grid gap-3" aria-live="polite">
                {matches.length === 0 && (
                  <p>No matching passages. Try another keyword.</p>
                )}
                {matches.map((p, i) => (
                  <article
                    key={i}
                    className="grid gap-2 bg-indigo-500/10 rounded-xl p-4"
                  >
                    <strong>
                      {docs
                        .find((d) => d.id === doc)
                        ?.name.toLowerCase()
                        .endsWith(".pdf")
                        ? "Page "
                        : "Section "}
                      {p.page}
                    </strong>
                    <p className="break-words whitespace-pre-wrap">{p.body}</p>
                  </article>
                ))}
              </div>
            )}
            {pending && (
              <div role="status" className="flex items-center gap-4">
                <span className="truncate flex-1">{pending}</span>
                <small>{reply ? "Writing…" : "Thinking…"}</small>
                <button type="button" onClick={() => ctrl.current?.abort()}>
                  Stop generation
                </button>
              </div>
            )}
            {engine !== "search" && (
              <div className="flex flex-wrap gap-3 items-center">
                {outlines.length > 0 && (
                  <label>
                    Syllabus topic
                    <select
                      value={unit}
                      onChange={(e) => setUnit(e.target.value)}
                    >
                      <option value="">No topic selected</option>
                      {outlines.map((s) => (
                        <optgroup label={s.value.title} key={s.id}>
                          {s.value.topics.map((t) => (
                            <option value={t.id} key={t.id}>
                              {t.subject} · {t.topic}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </label>
                )}
                <label>
                  Create with Tutor
                  <select
                    disabled={busy}
                    value={material}
                    onChange={(e) => {
                      pick(e.target.value);
                      write(
                        (
                          (e.target.value
                            ? "Create " + e.target.value + " on "
                            : "") +
                          (material &&
                          draft.startsWith("Create " + material + " on ")
                            ? draft.slice(material.length + 11)
                            : draft)
                        ).slice(0, 4000),
                      );
                    }}
                  >
                    <option value="">Ask a question</option>
                    {resourceTypes.map((r) => (
                      <option key={r}>{r}</option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={personal}
                    onChange={(e) => personalize(e.target.checked)}
                  />
                  Use my course, preferences and topic scores
                </label>
              </div>
            )}
            <textarea
              aria-label="Question"
              required
              rows={3}
              maxLength={4000}
              placeholder={
                engine === "search"
                  ? "Enter keywords…"
                  : doc
                    ? "Ask a question about this document…"
                    : "Ask about any topic…"
              }
              value={draft}
              disabled={busy}
              onChange={(e) => write(e.target.value)}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  (e.metaKey || e.ctrlKey) &&
                  !e.nativeEvent.isComposing
                ) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
            />
            <div
              className={"grid gap-3" + (docs.length ? " sm:grid-cols-2" : "")}
            >
              {docs.length > 0 && (
                <label>
                  Reference
                  <select
                    name="doc"
                    disabled={busy}
                    value={doc}
                    onChange={(e) => setDoc(e.target.value)}
                  >
                    <option value="">No document</option>
                    {docs.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.subject ? d.subject + " · " : ""}
                        {d.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {engine !== "search" && (
                <label>
                  Teaching style
                  <select
                    name="mode"
                    disabled={busy}
                    value={mode}
                    onChange={(e) => setMode(e.target.value)}
                  >
                    {Object.keys(modes).map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            <div className="flex flex-wrap gap-3">
              <Button
                type="button"
                disabled={busy}
                secondary
                aria-expanded={attach}
                onClick={() => setAttach(!attach)}
              >
                <Paperclip size={16} />
                {attach ? "Cancel upload" : "Upload document"}
              </Button>
              <Button
                className="flex-1 whitespace-nowrap"
                disabled={!canAsk || !draft.trim()}
              >
                {engine === "search"
                  ? "Find passages"
                  : busy && !attach
                    ? "Thinking…"
                    : "Ask tutor"}
              </Button>
            </div>
          </form>
          {attach && (
            <div className="mt-4">
              <DocumentUpload
                {...props}
                localImage={hostedTutor || engine !== "cloud"}
                onUploaded={(id) => {
                  setDoc(id);
                  setAttach(false);
                }}
              />
            </div>
          )}
        </div>
      </div>
    </>
  );
}
