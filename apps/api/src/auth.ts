import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { GoogleGenAI } from "@google/genai";
import type { RequestHandler } from "express";
declare global {
  namespace Express {
    interface Locals {
      db: SupabaseClient;
      uid: string;
      hostedTutor?: boolean;
      ai: GoogleGenAI;
      model: string;
    }
  }
}
export class Problem extends Error {
  constructor(
    message: string,
    public status = 400,
    public retryAfter?: number,
  ) {
    super(message);
  }
}
export const authorize: RequestHandler = async (req, res, next) => {
  const token = req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
  if (!token) throw new Problem("Please sign in again.", 401);
  const {
    SUPABASE_URL: url,
    SUPABASE_ANON_KEY: key,
    GEMINI_API_KEY: apiKey,
    GEMINI_MODEL: model,
  } = process.env;
  if (!url || !key)
    throw new Problem("Supabase is not configured on the API.", 503);
  const db = createClient(url, key, {
    global: { headers: { Authorization: "Bearer " + token } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user)
    throw new Problem("Session expired. Please log in again.", 401);
  // Server policy is authoritative even when old Gemini credentials still exist.
  if (process.env.NEXUS_AI_MODE === "cloudflare" && req.path === "/tutor") {
    Object.assign(res.locals, { db, uid: data.user.id, hostedTutor: true });
    return next();
  }
  if (process.env.NEXUS_AI_MODE !== "gemini") {
    if (req.path !== "/documents")
      throw new Problem(
        "Use on-device AI. Refresh the site to load the current version.",
        403,
      );
    Object.assign(res.locals, { db, uid: data.user.id });
    return next();
  }
  // Text uploads don't require cloud inference. Image OCR checks again after parsing.
  if (req.path === "/documents") {
    Object.assign(res.locals, { db, uid: data.user.id });
    if (!apiKey || !model) return next();
  }
  if (!apiKey || !model)
    throw new Problem(
      "Configure GEMINI_API_KEY and GEMINI_MODEL on the API.",
      503,
    );
  Object.assign(res.locals, {
    db,
    uid: data.user.id,
    ai: new GoogleGenAI({
      apiKey,
      httpOptions: { retryOptions: { attempts: 1 } },
    }),
    model,
  });
  next();
};
// Shared with all API instances. Never send a model request without a reservation.
export async function reserveModel(
  { db }: Pick<Express.Locals, "db">,
  kind: "text" | "embedding",
) {
  const { data, error } = await db.rpc("reserve_model_call", {
    model_kind: kind,
  });
  if (error || !Number.isInteger(data) || data < 0)
    throw new Problem(
      "AI capacity could not be checked. Please try again shortly.",
      503,
    );
  if (data > 0)
    throw new Problem(
      data <= 60
        ? "AI is busy. Try again in " +
            data +
            (data === 1 ? " second." : " seconds.")
        : "Today's AI allowance is used up. Try again in about " +
            Math.ceil(data / 60) +
            " minutes. Your saved materials are still available.",
      429,
      data,
    );
}
export async function checked<T>(
  call: PromiseLike<{ data: T; error: unknown }>,
) {
  const { data, error } = await call;
  if (error || data == null)
    throw new Problem(
      "Database operation failed. Check the migration and permissions.",
      502,
    );
  return data;
}
