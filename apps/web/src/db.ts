import {
  types,
  syllabi,
  type Stored,
} from "../../../packages/shared/workspace";
import { channel, tabStorage } from "./tabSession";
import { createClient } from "@supabase/supabase-js";
const { VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: key } = import.meta.env;
// Only the isolated recovery client may consume a legacy reset fragment.
const resetPage =
  typeof window !== "undefined" && location.pathname === "/reset";
export const client =
  url && key
    ? createClient(url, key, {
        auth: {
          storage: tabStorage,
          storageKey: channel,
          detectSessionInUrl: !resetPage,
        },
      })
    : null;

export function db() {
  if (!client)
    throw Error(
      "Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in apps/web/.env.local and restart.",
    );
  return client;
}
export function message(e: unknown) {
  return e && typeof e === "object" && "message" in e
    ? String(e.message)
    : "Something went wrong. Please retry.";
}
import {
  general,
  sourceLabel,
  documentSubject,
} from "../../../packages/shared";
import type {
  Profile,
  Task,
  Turn,
  Doc,
  Attempt,
} from "../../../packages/shared";
export async function result<T>(
  promise: PromiseLike<{ data: T; error: unknown }>,
) {
  const { data, error } = await promise;
  if (error) throw error;
  return data;
}
export function owned<T extends { owner_id: string }>(row: T, ownerId: string) {
  if (!ownerId || row.owner_id !== ownerId)
    throw Error("Account mismatch. Please sign in again.");
  return row;
}
export async function accountToken(ownerId: string) {
  const {
    data: { session },
    error,
  } = await db().auth.getSession();
  if (error || !session || session.user.id !== ownerId)
    throw Error("Account changed. Please sign in again.");
  return session.access_token;
}
async function rows<T>(
  ownerId: string,
  table: string,
  order = "created_at",
  fields = "*",
) {
  const all: T[] = [];
  for (let i = 0; ; i += 500) {
    const page = await result(
      db()
        .from(table)
        .select(fields)
        .eq("owner_id", ownerId)
        .order(order, { ascending: order === "due" })
        .order("id")
        .range(i, i + 499)
        .returns<(T & { owner_id: string })[]>(),
    );
    for (const row of page ?? []) all.push(owned(row, ownerId));
    if (!page || page.length < 500) return all;
  }
}
export async function load(ownerId: string) {
  const [student, tasks, turns, docs, attempts, records] = await Promise.all([
    result(
      db()
        .from("profiles")
        .select("owner_id,name,course,university,semester")
        .eq("owner_id", ownerId)
        .maybeSingle<Profile & { owner_id: string }>(),
    ),
    rows<Task>(ownerId, "tasks", "due"),
    rows<Turn>(ownerId, "turns"),
    rows<Doc>(ownerId, "documents"),
    rows<Attempt>(
      ownerId,
      "attempts",
      "created_at",
      "id,owner_id,subject,difficulty,score,created_at,review",
    ),
    rows<StudyRecord>(ownerId, "study_records"),
  ]);
  if (student) owned(student, ownerId);
  await accountToken(ownerId);
  const labels = new Map(
    records
      .filter((r) => r.kind === "material" && r.label.startsWith("source:"))
      .map((r) => [
        r.label,
        documentSubject.safeParse(
          (r.payload as { subject?: unknown } | null)?.subject,
        ).data,
      ]),
  );
  const documents = docs.map((d) => ({
    ...d,
    subject: labels.get(sourceLabel(d.id)) || "",
  }));
  const subjects = [
    ...new Set(
      [
        ...syllabi(records).flatMap((s) =>
          s.value.topics.map((t) => t.subject),
        ),
        ...documents.map((d) => d.subject),
        ...attempts.map((a) => a.subject),
        ...records.filter((r) => r.kind === "plan").map((r) => r.label),
        ...tasks.map((t) => t.subject),
        ...turns.map((t) => t.subject),
      ].filter((s) => s && s !== general && s.length <= 250),
    ),
  ];
  return {
    ownerId,
    student,
    tasks,
    turns,
    docs: documents,
    attempts,
    records,
    subjects,
  };
}
export type Data = Awaited<ReturnType<typeof load>> & { student: Profile };
export type Props = {
  data: Data;
  run: (fn: () => Promise<unknown>, success?: string) => Promise<void>;
  busy: boolean;
};
import {cloudEnabled, hostedTutor} from "./deviceAssets";
export class CapacityError extends Error {}
export async function post(
  ownerId: string,
  path: string,
  input: object,
  signal?: AbortSignal,
) {
  const token = await accountToken(ownerId);
  if (!cloudEnabled && path !== "documents" && !(hostedTutor && path === "tutor")) {
    const {studyLocally}=await import("./deviceStudy");
    return studyLocally(ownerId,path,input,signal);
  }
  const upload = input instanceof FormData;
  const res = await fetch(
    (import.meta.env.VITE_API_URL || "/api") + "/" + path,
    {
      method: "POST",
      signal,
      headers: {
        Authorization: "Bearer " + token,
        ...(upload ? {} : { "Content-Type": "application/json" }),
      },
      body: upload ? input : JSON.stringify(input),
    },
  );
  await accountToken(ownerId);
  if (!res.ok) {
    const message =
      (await res.json().catch(() => null))?.error ||
      "API unavailable. Check the server configuration.";
    if ([429, 502, 503, 504].includes(res.status))
      throw new CapacityError(message);
    throw Error(message);
  }
  return res;
}
export async function consume(res: Response, append: (s: string) => void) {
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) throw Error("Stream interrupted. Please retry.");
    buffer += value;
    const lines = buffer.split("\n");
    buffer = lines.pop()!;
    for (const line of lines) {
      const obj = JSON.parse(line);
      if (obj.error) throw Error(obj.error);
      if (obj.done) return;
      append(obj.text);
    }
  }
}

export const providers = ["google", "apple", "github"] as const;
export type SocialProvider = (typeof providers)[number];
export async function availableProviders(): Promise<SocialProvider[]> {
  if (!client) return [];
  const response = await fetch(url.replace(/\/$/, "") + "/auth/v1/settings", {
    headers: { apikey: key },
  });
  if (!response.ok) throw Error("Cannot check sign-in options");
  const { external } = await response.json();
  return providers.filter((id) => external?.[id] === true);
}
export type StudyRecord = Stored;
export async function removeStudy(
  ownerId: string,
  kind: Stored["kind"],
  label: string,
) {
  await accountToken(ownerId);
  return result(
    db()
      .from("study_records")
      .delete()
      .eq("owner_id", ownerId)
      .eq("kind", kind)
      .eq("label", label),
  );
}
export async function saveStudy(
  ownerId: string,
  kind: StudyRecord["kind"],
  label: string,
  payload: unknown,
) {
  if (kind in types) payload = types[kind as keyof typeof types].parse(payload);
  const {
    data: { user },
    error,
  } = await db().auth.getUser();
  if (error || !user || user.id !== ownerId)
    throw Error("Please sign in again.");
  return result(
    db()
      .from("study_records")
      .upsert(
        { owner_id: user.id, kind, label, payload },
        { onConflict: "owner_id,kind,label" },
      )
      .select("id")
      .single(),
  );
}
