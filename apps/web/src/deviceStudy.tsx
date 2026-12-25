import { createRoot } from "react-dom/client";
import { DeviceSetup } from "./DeviceTutor";
import type { DeviceModel } from "./deviceModel";
import { hasWeights } from "./deviceAssets";
import { actions, generateOnDevice } from "./deviceGenerate";
import { accountToken, db, result, owned } from "./db";

export async function studyLocally(
  ownerId: string,
  path: string,
  input: object,
  signal?: AbortSignal,
) {
  if (!Object.hasOwn(actions, path))
    throw Error("This study action isn't supported on this device.");
  const job = new AbortController();
  const cancel = () => job.abort();
  signal?.throwIfAborted();
  signal?.addEventListener("abort", cancel, { once: true });
  window.addEventListener("pagehide", cancel);
  window.addEventListener("popstate", cancel);
  const dialog = document.createElement("dialog");
  dialog.className =
    "p-6 rounded-2xl m-auto bg-[#10142a] text-white max-w-[min(94vw,460px)] backdrop:bg-black/70";
  dialog.setAttribute("aria-label", "On-device study tools");
  document.body.append(dialog);
  const root = createRoot(dialog);
  dialog.addEventListener("cancel", cancel);
  dialog.showModal();
  let manual = false;
  let model: DeviceModel | undefined;
  let accept: (model: DeviceModel) => void;
  const show = (note: string) =>
    root.render(
      <div className="grid gap-4">
        <h3>On-device AI</h3>
        {manual && (
          <div hidden={!!model}>
            <DeviceSetup
              disabled={!!model}
              onReady={(device) => {
                if (device) accept(device);
              }}
            />
          </div>
        )}
        <p role="status">{note}</p>
        <button
          type="button"
          className="justify-self-end underline"
          onClick={cancel}
        >
          Cancel
        </button>
      </div>,
    );
  try {
    const form = input as {
      source?: string;
      kind?: string;
      doc?: string;
      coding?: number;
    };
    const documentPractice =
      form.doc &&
      ((path === "paper" && form.coding === 0) ||
        (path === "assessment" &&
          form.source === "Document" &&
          [
            "MCQ",
            "Multiple select",
            "True or false",
            "Fill in the blank",
          ].includes(form.kind || "")));
    if (!documentPractice) {
      show("Checking for a saved model…");
      const cached = await hasWeights();
      job.signal.throwIfAborted();
      if (cached) {
        const { startDevice } = await import("./deviceModel");
        model = await startDevice(job.signal, show);
      } else {
        manual = true;
        model = await new Promise<DeviceModel>((resolve, reject) => {
          accept = resolve;
          job.signal.addEventListener(
            "abort",
            () => reject(job.signal.reason),
            {
              once: true,
            },
          );
          show("Start the model to continue with your request.");
        });
      }
    }
    await accountToken(ownerId);
    job.signal.throwIfAborted();
    show("Working on this device. Keep this tab open.");
    const response = await actions[path as keyof typeof actions](
      {
        generate: generateOnDevice(model, job.signal, show),
        async excerpts(doc) {
          await accountToken(ownerId);
          const pages = await result(
            db()
              .from("chunks")
              .select("owner_id,document_id,page,body")
              .eq("owner_id", ownerId)
              .eq("document_id", doc)
              .order("page")
              .order("id")
              .limit(200)
              .abortSignal(job.signal),
          );
          if (
            !pages?.length ||
            pages.some((row) => owned(row, ownerId).document_id !== doc)
          )
            throw Error("Could not open that document.");
          return pages.map(({ page, body }) => ({ page, body }));
        },
      },
      input,
    );
    job.signal.throwIfAborted();
    await accountToken(ownerId);
    return Response.json(response);
  } catch (error) {
    if (job.signal.aborted) throw Error("Generation cancelled.");
    if (error instanceof SyntaxError)
      throw Error("The response was incomplete. Try a shorter task.");
    throw error;
  } finally {
    window.removeEventListener("popstate", cancel);
    window.removeEventListener("pagehide", cancel);
    signal?.removeEventListener("abort", cancel);
    root.unmount();
    dialog.close();
    dialog.remove();
    if (!manual) await model?.close();
  }
}
