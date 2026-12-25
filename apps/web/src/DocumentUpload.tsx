import { cloudEnabled } from "./deviceAssets";
import { extension, fileTypes } from "../../../packages/shared";
import { Button } from "./components/ui/button";
import { db, post, result, type Props } from "./db";
import SubjectField from "./SubjectField";

export default function DocumentUpload({
  data: { ownerId, subjects },
  busy,
  run,
  onUploaded,
  localImage = !cloudEnabled,
}: Props & { localImage?: boolean; onUploaded?: (id: string) => void }) {
  return (
    <form
      className="panel grid gap-4 sm:grid-cols-2 mb-6"
      onSubmit={(e) => {
        e.preventDefault();
        if (busy) return;
        const form = e.currentTarget;
        const body = new FormData(form);
        run(
          async () => {
            const file = body.get("file") as File;
            const ext = extension(file.name);
            if (!fileTypes.includes(ext))
              throw Error(
                "Unsupported file type. Export the document as PDF or text.",
              );
            if (!file.size) throw Error("This file is empty.");
            if (file.size > 10 * 1024 * 1024)
              throw Error("Maximum size is 10 MB.");
            let response: Response;
            if (file.size <= 4 * 1024 * 1024) {
              if (localImage && ["jpg", "jpeg", "png"].includes(ext)) {
                const { readImage } = await import("./localOcr");
                body.set("ocrText", await readImage(file));
              }
              response = await post(ownerId, "documents", body);
            } else {
              if (ext !== "pdf")
                throw Error(
                  "Use a file up to 4 MB or export it as a PDF up to 10 MB.",
                );
              const {
                data: { session },
              } = await db().auth.getSession();
              if (!session || session.user.id !== ownerId)
                throw Error("Please sign in again.");
              const uploadId = crypto.randomUUID();
              const bucket = db().storage.from("notes");
              const path = ownerId + "/pending/" + uploadId + ".pdf";
              await result(
                bucket.upload(path, file, { contentType: "application/pdf" }),
              );
              try {
                response = await post(ownerId, "documents", {
                  uploadId,
                  name: file.name,
                  subject: body.get("subject"),
                });
              } finally {
                await bucket.remove([path]);
              }
            }
            const { id } = await response.json();
            form.reset();
            onUploaded?.(id);
          },
          onUploaded ? "Document attached." : "Document saved to your library.",
        );
      }}
    >
      <label>
        Document
        <input
          name="file"
          required
          disabled={busy}
          type="file"
          accept={fileTypes.map((ext) => "." + ext).join(",")}
        />
      </label>
      <SubjectField suggestions={subjects} disabled={busy} />
      <p className="text-sm sm:col-span-2">
        PDF with selectable text · 10 MB, 150 pages. DOCX, PPTX, XLSX,
        OpenDocument, CSV, Markdown, text and PNG/JPEG images{" "}
        {localImage ? "(local English OCR)" : "(cloud OCR)"} · 4 MB. Originals
        and extracted text are saved privately. Identical uploads reuse the
        existing copy.
      </p>
      <Button disabled={busy}>
        {busy
          ? "Processing…"
          : onUploaded
            ? "Upload and attach"
            : "Upload and index"}
      </Button>
    </form>
  );
}
