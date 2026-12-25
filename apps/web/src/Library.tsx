import { useState } from "react";
import { z } from "zod";
import { syllabi } from "../../../packages/shared/workspace";
import { accountToken } from "./db";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { BookOpen } from "lucide-react";
import { extension, sourceLabel } from "../../../packages/shared";
import { Button } from "./components/ui/button";
import DocumentUpload from "./DocumentUpload";
import Materials from "./Materials";
import SubjectField from "./SubjectField";
import { db, owned, result, saveStudy, type Props } from "./db";

function Reader({ id, ownerId }: { id: string; ownerId: string }) {
  const query = useQuery({
    queryKey: ["source-text", ownerId, id],
    gcTime: 0,
    retry: false,
    queryFn: async () => {
      const parts = await result(
        db()
          .from("chunks")
          .select("owner_id,document_id,page,body")
          .eq("owner_id", ownerId)
          .eq("document_id", id)
          .order("page")
          .order("id"),
      );
      if (
        !parts?.length ||
        parts.some((p) => owned(p, ownerId).document_id !== id)
      )
        throw Error("Missing source");
      return parts;
    },
  });
  return (
    <>
      <Link to="/app/library">← Library</Link>
      {query.isError ? (
        <p role="alert">Could not open this document.</p>
      ) : !query.data ? (
        <p>Loading…</p>
      ) : (
        query.data.map((p) => (
          <article key={p.page} className="mt-4">
            <small>SECTION {p.page}</small>
            <p className="whitespace-pre-wrap break-words">{p.body}</p>
          </article>
        ))
      )}
    </>
  );
}

import Shelf from "./Shelf";
export default function Library(props: Props) {
  const {
    data: { docs, ownerId, subjects },
    run,
    busy,
  } = props;
  const [params] = useSearchParams();
  const outlines = syllabi(props.data.records);
  const [query, search] = useState(""),
    [subject, filter] = useState(""),
    [category, categoryFilter] = useState(""),
    [order, sort] = useState("Newest");
  const metadata = z.object({
    index: z.literal("terms-v1").optional(),
    category: z.string().trim().max(90).default(""),
    syllabusId: z.union([z.literal(""), z.uuid()]).default(""),
  });
  const documents = docs.map((d) => {
    const info = metadata.safeParse(
      props.data.records.find(
        (r) => r.kind === "material" && r.label === sourceLabel(d.id),
      )?.payload,
    ).data;
    const ext = d.original_ext || extension(d.name);
    return {
      ...d,
      index: info?.index,
      category: info?.category || "",
      outline: outlines.find((s) => s.label === info?.syllabusId),
      ext,
      ready: !d.status || d.status === "ready",
      bucket:
        ext === "pdf" ? "notes" : d.original_ext ? "learning-originals" : "",
      path: ownerId + "/" + d.id + "." + ext,
    };
  });
  const visible = documents.filter(
    (d) =>
      (!subject || d.subject === subject) &&
      (!category || d.category === category) &&
      [d.name, d.subject, d.category, d.outline?.value.title]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  if (order === "Oldest") visible.reverse();
  const id = params.get("kit");
  const read = docs.find((d) => d.id === params.get("read"));
  if (id) return <Materials key={id} {...props} id={id} />;
  if (read)
    return (
      <>
        <h2>{read.name}</h2>
        <Reader key={read.id} ownerId={ownerId} id={read.id} />
      </>
    );
  return (
    <>
      <small>KNOWLEDGE BASE</small>
      <h2>Smart Library</h2>
      <DocumentUpload {...props} />
      <Shelf {...props} />
      {documents.length > 0 && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 my-5">
          <input
            type="search"
            placeholder="Search library"
            aria-label="Search library"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <select
            aria-label="Filter by subject"
            value={subject}
            onChange={(e) => filter(e.target.value)}
          >
            <option value="">All subjects</option>
            {[...new Set(documents.map((d) => d.subject).filter(Boolean))].map(
              (s) => (
                <option key={s} value={s}>
                  Subject · {s}
                </option>
              ),
            )}
          </select>
          <select
            aria-label="Filter by category"
            value={category}
            onChange={(e) => categoryFilter(e.target.value)}
          >
            <option value="">All categories</option>
            {[...new Set(documents.map((d) => d.category).filter(Boolean))].map(
              (s) => (
                <option key={s}>{s}</option>
              ),
            )}
          </select>
          <select
            aria-label="Upload date"
            value={order}
            onChange={(e) => sort(e.target.value)}
          >
            <option>Newest</option>
            <option>Oldest</option>
          </select>
        </div>
      )}
      {!!docs.length && !visible.length && <p>No matching documents.</p>}
      <div className="cards">
        {visible.map((d) => (
          <article key={d.id} className="min-w-0">
            <BookOpen />
            <h3 className="break-words">{d.name}</h3>
            <p className="my-3 text-sm">
              {[
                d.status || "ready",
                new Date(d.created_at).toLocaleDateString(),
                d.bytes && Math.ceil(d.bytes / 1024) + " KB",
                d.category,
                d.outline?.value.title,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {!d.ready && (
              <p>
                {d.status === "failed"
                  ? "Processing failed. Retry by uploading the file again."
                  : "Processing… Reopen the library to check progress."}
              </p>
            )}
            {(d.status !== "processing" ||
              Date.now() - Date.parse(d.created_at) > 600000) && (
              <button
                className="text-sm mb-3"
                disabled={busy}
                onClick={() => {
                  if (
                    confirm(
                      "Delete " +
                        d.name +
                        ", its source text and study kit? Saved conversations will remain.",
                    )
                  )
                    run(async () => {
                      await accountToken(ownerId);
                      if (d.bucket)
                        await result(
                          db().storage.from(d.bucket).remove([d.path]),
                        );
                      await result(
                        db()
                          .from("documents")
                          .delete()
                          .eq("owner_id", ownerId)
                          .eq("id", d.id)
                          .select("id")
                          .single(),
                      );
                    }, "Document deleted.");
                }}
              >
                Delete document
              </button>
            )}
            {d.ready && (
              <>
                <details key={d.subject} className="mb-4">
                  <summary className="text-sm text-cyan-300 cursor-pointer break-words">
                    {d.subject || "Add subject"}
                  </summary>
                  <form
                    className="grid gap-2 mt-3"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const form = new FormData(e.currentTarget);
                      const subject = String(
                        new FormData(e.currentTarget).get("subject"),
                      ).trim();
                      run(
                        () =>
                          saveStudy(ownerId, "material", sourceLabel(d.id), {
                            subject,
                            ...metadata.parse(Object.fromEntries(form)),
                            index: d.index,
                          }),
                        "Subject saved.",
                      );
                    }}
                  >
                    <SubjectField
                      suggestions={subjects}
                      defaultValue={d.subject}
                      disabled={busy}
                    />
                    <label>
                      Category
                      <input
                        name="category"
                        maxLength={90}
                        defaultValue={d.category}
                      />
                    </label>
                    <label>
                      Associated syllabus
                      <select
                        name="syllabusId"
                        defaultValue={d.outline?.label || ""}
                      >
                        <option value="">None</option>
                        {outlines.map((s) => (
                          <option key={s.label} value={s.label}>
                            {s.value.title}
                          </option>
                        ))}
                      </select>
                    </label>
                    <Button secondary disabled={busy}>
                      Save subject
                    </Button>
                  </form>
                </details>
                <div className="flex flex-wrap gap-2">
                  <Button asChild>
                    <Link to={"/app/tutor?doc=" + d.id}>Ask tutor</Link>
                  </Button>
                  <Button secondary asChild>
                    <Link to={"/app/library?kit=" + d.id}>Study kit</Link>
                  </Button>
                  <Button secondary asChild>
                    <Link to={"/app/quiz?custom=1&doc=" + d.id}>
                      Create quiz
                    </Link>
                  </Button>
                  <Button
                    secondary
                    disabled={busy}
                    onClick={() => {
                      const base = prompt(
                        "Document name without extension",
                        d.name.slice(0, -d.ext.length - 1),
                      )?.trim();
                      if (base)
                        run(async () => {
                          const name = z
                            .string()
                            .max(255)
                            .regex(/^[^/\\]+$/)
                            .parse(base + "." + d.ext);
                          await accountToken(ownerId);
                          await result(
                            db()
                              .from("documents")
                              .update({ name })
                              .eq("owner_id", ownerId)
                              .eq("id", d.id)
                              .select("id")
                              .single(),
                          );
                        }, "Document renamed.");
                    }}
                  >
                    Rename
                  </Button>
                  <Button
                    secondary
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        await accountToken(ownerId);
                        const blob = d.bucket
                          ? await result(
                              db().storage.from(d.bucket).download(d.path),
                            )
                          : new Blob(
                              [
                                (
                                  (await result(
                                    db()
                                      .from("chunks")
                                      .select("body")
                                      .eq("owner_id", ownerId)
                                      .eq("document_id", d.id)
                                      .order("page")
                                      .order("id"),
                                  )) || []
                                )
                                  .map((p) => p.body)
                                  .join("\n"),
                              ],
                              { type: "text/plain" },
                            );
                        if (!blob || !blob.size)
                          throw Error("No saved content found.");
                        await accountToken(ownerId);
                        const a = document.createElement("a");
                        a.href = URL.createObjectURL(blob);
                        a.download =
                          d.name + (d.bucket || d.ext === "txt" ? "" : ".txt");
                        a.click();
                        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
                      })
                    }
                  >
                    {d.bucket ? "Download" : "Download text"}
                  </Button>
                  {extension(d.name) === "pdf" ? (
                    <Button
                      secondary
                      disabled={busy}
                      onClick={() =>
                        run(async () => {
                          const user = (await db().auth.getUser()).data.user;
                          if (user?.id !== ownerId)
                            throw Error("Please sign in again.");
                          const link = await result(
                            db()
                              .storage.from("notes")
                              .createSignedUrl(
                                ownerId + "/" + d.id + ".pdf",
                                120,
                              ),
                          );
                          if (link) location.assign(link.signedUrl);
                        })
                      }
                    >
                      Open PDF
                    </Button>
                  ) : (
                    <Button secondary asChild>
                      <Link to={"/app/library?read=" + d.id}>Read text</Link>
                    </Button>
                  )}
                </div>
              </>
            )}
          </article>
        ))}
      </div>
      {!docs.length && <p>No documents yet.</p>}
    </>
  );
}
