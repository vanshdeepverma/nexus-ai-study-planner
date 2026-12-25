import "dotenv/config";
import { StudyError } from "../../../packages/shared/generators.ts";
import { ApiError } from "@google/genai";
import express from "express";
import cors from "cors";
export const app = express();
app.disable("x-powered-by");
app.use(
  cors({ origin: process.env.WEB_ORIGIN || "http://localhost:5173" }),
  express.json({ limit: "64kb" }),
);
app.get("/api/health", (_, res) =>
  res
    .set(
      "X-Nexus-AI",
      process.env.NEXUS_AI_MODE === "cloudflare"
        ? "cloudflare"
        : process.env.NEXUS_AI_MODE === "gemini"
          ? "gemini"
          : "device",
    )
    .json({ ok: true }),
);
import { rateLimit } from "express-rate-limit";
import { ZodError } from "zod";
import { authorize, Problem } from "./auth.ts";
import { tutor } from "./tutor.ts";
import type { ErrorRequestHandler } from "express";
app.use(
  "/api",
  authorize,
  rateLimit({
    windowMs: 60000,
    limit: 15,
    keyGenerator: (_, res) => res.locals.uid,
    message: { error: "Please wait a minute before trying again." },
  }),
);
import { indexDocument, upload } from "./notes.ts";
import { MulterError } from "multer";
app.post("/api/documents", upload, indexDocument);
app.post("/api/tutor", tutor);
const errors: ErrorRequestHandler = (e, _req, res, _next) => {
  const issue =
    e.status === 413
      ? new Problem("Request too large. Shorten the input and retry.", 413)
      : e instanceof MulterError
        ? new Problem(
            "Upload one document with a subject up to 250 characters. PDFs can be up to 10 MB and other files up to 4 MB.",
          )
        : e instanceof Problem || e instanceof StudyError
          ? e instanceof Problem
            ? e
            : new Problem(e.message, e.status)
          : e instanceof ApiError
            ? new Problem(
                e.status === 429
                  ? "Gemini is at capacity. Please try again later. You can still use saved materials."
                  : e.status === 503
                    ? "Gemini is temporarily busy. Try again shortly."
                    : "Gemini could not complete this request (HTTP " +
                      e.status +
                      "). Check the selected model and API settings.",
                e.status === 429 ? 429 : 502,
              )
            : e instanceof ZodError || e.status === 400
              ? new Problem("Invalid request. Check the fields.")
              : new Problem(
                  "Request failed. Check the API models, quota and service availability.",
                  502,
                );
  if (!res.headersSent && issue.retryAfter)
    res.set("Retry-After", String(issue.retryAfter));
  if (res.headersSent) res.end(JSON.stringify({ error: issue.message }) + "\n");
  else res.status(issue.status).json({ error: issue.message });
};
import { generate } from "./quiz.ts";
app.post("/api/quiz", generate);
import {
  materials,
  paper,
  mark,
  analyze,
  syllabus,
  coaching,
} from "./study.ts";
app.post("/api/analyze", analyze);
app.post("/api/syllabus", syllabus);
app.post("/api/coach", coaching);
app.post("/api/paper", paper);
app.post("/api/mark", mark);
app.post("/api/materials", materials);
import { buildAssessment, reviewAnswers } from "./assessment.ts";
app.post("/api/assessment", buildAssessment);
app.post("/api/evaluate", reviewAnswers);
app.use(errors);
