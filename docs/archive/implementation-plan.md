# NEXUS AI implementation plan

This is a historical plan. See [the current setup](../../README.md) and [release checks](production-checks.md) for the latest state.

Audited 22 December 2026. This plan is for the existing npm workspace. The production alias is [NEXUS AI](https://nexus-ai-study-planner.vercel.app). Preserve the current release until its replacement passes the checks below.

## 1. Current architecture

- Vite builds React and TypeScript from `apps/web`. `main.tsx` routes the landing page and sends the remaining paths through `Auth.tsx`. `Workspace.tsx` chooses screens by the second path component. `/app/learn?tab=` switches among insights, roadmap, review, exams, Java and progress. TanStack Query caches one workspace per owner. Mutations refetch it.
- `db.ts` requests owner-filtered pages of profiles, tasks, turns, documents, attempts and study records. The SDK makes most writes directly with the learner's token. Profile photos and circle rankings have separate queries. Tab-specific storage, server identity verification, isolated recovery sessions and sign-out markers protect account changes.
- `api/[...path].ts` exports the Express app in `apps/api/src/app.ts`. Health is public. Documents, tutor, quiz, syllabus, paper, mark and materials require Supabase getUser, a user-scoped client and a process-local rate limit. Vercel serves the SPA and API together, with a 120-second function ceiling. The Vite development proxy targets the separate local API. The Render configuration is optional.
- Migrations 001–004 create profiles, tasks, turns, attempts, documents, chunks, study_records, study_circles and profile_photos. All use RLS. Composite owner/document keys protect chunks. The invoker function match_notes ranks 768-dimensional vectors for one owned document. The restricted circle function returns nicknames and points only. The private notes bucket permits PDFs in the user's path.
- `notes.ts` extracts PDF text with PDF.js and embeds batches. `textDocuments.ts` extracts supported text and Office documents. Files over 4 MiB are staged for PDFs only. `tutor.ts` streams Gemini output and stores finished exchanges. `study.ts` validates structured Gemini results. `packages/shared` contains scoring, evidence, scheduling, recall, XP and the Java paper.

## 2. What already works

Keep four-field onboarding, password and Google sign-in, code-based recovery, profile pictures, settings, unrestricted questions, seven teaching styles, Markdown and math, document Q&A and kits, five-question quizzes, retry, spaced review, planning, timed exams, browser Java, circles and XP. Preserve old URLs, stored attempts, PDF paths and exam drafts. Keep all new academic fields optional and outside signup.

## 3. Audit findings

- The existing dashboard counts recent actions. It cannot infer elapsed study time from a planned duration. A card flip has no saved history. Quiz evidence assumes five single-answer questions. Exam and activity histories use different shapes.
- The syllabus API proposes a flat list for a roadmap. It has no hierarchy, review step or durable topic identity. The planner lacks month view and task edits. The coding lab contains a Java-only exercise list.
- Chat groups turns by thread in the browser. No stable title, management actions, cancel control or saved resource relationship exists. General and file-grounded prompts need an explicit boundary.
- The library stores a subject under a source label and a kit under a different label. Older non-PDF originals were discarded, so only their extracted text can be recovered. No dependable historic byte counts, content deduplication or upload history exist.
- All workspace data loads eagerly. Client-reported scores are suitable for practice. Per-process throttling does not establish an aggregate classroom budget. The checkout has no commits or remote. Keep a local source snapshot before broad edits. No hosted database administrator credentials were found in the configured app.

## 4. Required product changes

Use one student workspace. Link approved syllabus topics to tutoring, materials, assessments, revisions and planning. Show measured history with empty states where evidence is missing. Add optional academic context, conversation management, an editable syllabus tree, private document management, availability-aware planning, adaptive practice, isolated execution where a compiler exists, and flexible graded assessments. Keep the existing simpler workflows accessible.

## 5. Data plan

- Reuse profiles, tasks, turns, documents, chunks, attempts and study_records. Extend the existing owner/kind/label key with validated record types for academic settings, sessions, card reviews, thread metadata, resources, syllabi, assessments and submissions. Use stable identifiers for linked topics and attempts. Derive timelines, revision queues and performance from the canonical records instead of maintaining duplicate counters.
- Add an additive migration, test it after inserting legacy data, and exercise owner-only reads, inserts, updates and deletes under two roles. Add owner-scoped content identity and source metadata for new documents. Retain old paths and extracted text. Keep originals private. No rewriting personal records or backfilling fabricated values.
- Continue using the signed-in learner's JWT. Check ownership in the UI, API, database, vector function and storage policies. Never place administrative credentials or provider keys in the frontend.

## 6. API plan

Keep existing paths. Add protected endpoints for structured syllabus extraction, performance coaching, assessment generation and rubric feedback. Extend the tutor protocol for optional context, cancellation and regeneration. Derive document evidence through owned queries. Validate AI inputs and generated shapes with Zod. Preserve the current upload limits and chunking pipeline. Enforce request and output limits. Never execute programs in Express.

## 7. Delivery sequence

| Phase | Changes and acceptance criteria |
| --- | --- |
| 0 | Inspect code, schema, release path and tests. Write this plan before edits. |
| 1 | Add backward-compatible storage contracts, ownership checks and policy tests. Keep old records readable. |
| 2 | Add optional profile fields, logged study time, card events, charts, recommendations and a saved activity timeline. Verify empty and populated accounts. |
| 3 | Add conversation controls, search, context, source selection, streaming cancellation and reusable outputs. Verify completed and interrupted streams. |
| 4 | Parse an owned upload into a proposed tree. Review and edit before approval. Verify topic state and cross-links. |
| 5 | Add library controls, original-file handling, previews, deduplication and status. Verify old files and error handling. |
| 6 | Extend day/week planning, calendar, task editing and availability. Preserve finished work during rescheduling. |
| 7 | Keep browser Java. Add isolated supported runtimes, submission history and course-sensitive entry points. Disable unavailable compilers. |
| 8 | Add a configurable assessment path with saved questions, answer types, marking and feedback. Keep legacy practice available. |
| 9 | Share evidence, weak topics, revision and planner priorities across routes. Check a complete learner journey. |
| 10 | Finish navigation, mobile layouts, privacy, regression and deployment checks. Require the matching hosted schema and a passing build before rollout. |

## 8. Verification and release

For each change run TypeScript, Vitest, focused Playwright integration and authentication checks, and the PostgreSQL policy suite on a new local cluster. Exercise the full desktop/mobile suite, production build and dependency audit at release. Keep network AI checks separate from fixtures, use synthetic study content only, and record what is verified. Browser fixtures cannot prove production email delivery or OAuth consent. Never use a real student's profile for a test. Apply schema before the dependent build, retain the last known good deployment for rollback and preserve all existing records.

No new paid service is assumed. Reuse Gemini and its existing quota. Images need an OCR-capable path. Additional hosted compilers would receive submitted source and input, require an isolated service, operator credentials, a quota and potentially hosting charges. Keep such integrations disabled unless deliberately configured. Record phase evidence and unresolved gates below.

## Execution log

- Phase 0 completed. Inspected source, tests, SQL migrations, auth and recovery, storage, model calls, deployment settings and the CI workflow. No production data changed.
- Phase 1 added migration 005, owner-scoped storage for private originals, stable record types and transactional thread removal. A fresh cluster preserved legacy rows and blocked cross-user writes, deletes, vector access and storage paths. TypeScript, 25 unit checks and six desktop authentication checks passed.
- Phase 2 added academic preferences, session and review logging, analytics, timelines and opt-in study coaching. TypeScript, 26 unit checks, eight desktop checks and isolated PostgreSQL policies passed.
- Phase 3 added searchable, renameable threads, cancellation, latest-turn replacement, syntax highlighting, context choices and tutor saves. TypeScript, 26 unit checks, nine desktop checks and PostgreSQL isolation passed.
- Phase 4 added syllabus drafts, topic tracking, revision actions, tutor handoff, and image transcription. Fixed a progress locator and simplified the nested model grammar after a live 400. Real Gemini extracted a synthetic physics syllabus. TypeScript, 26 unit checks, eight desktop checks and ownership tests passed. Image accuracy depends on the upload.
- Phase 5 extended private storage, owner-scoped upload deduplication, status and library management. TypeScript, 27 unit checks including repeat upload, seven desktop checks and PostgreSQL ownership checks passed.
- Phase 6 added syllabus-driven roadmaps, flexible days, time preferences, calendar, editing, rescheduling, upcoming exams and revisions. After a timeout during exam reload, a fresh cluster passed PostgreSQL checks, TypeScript, 28 unit checks and all eight desktop checks.
- Phase 7 added a browser worker and isolated QuickJS guest for JavaScript and transpiled TypeScript, submission history and domain-based practice. Existing Java remains in its own WASM worker. TypeScript, 28 unit checks, nine desktop checks (including a loop timeout and restricted globals) and the ownership suite passed. Other compilers are unavailable. Java uses its packaged runtime memory behavior.
- Phase 8 added the reusable assessment builder, seven formats, drafts, time limits, grading, feedback and rescheduling. Real Gemini returned two multiple-select questions and graded written responses. TypeScript, 30 unit checks, seven desktop checks including draft persistence and all PostgreSQL checks passed.
- Phase 9 unified assessment evidence, statistics, syllabus accuracy, rewards, revisions, focus recommendations and recall. TypeScript, 30 unit checks, nine desktop checks and isolation passed. The tested flow moves an edited topic from the syllabus through a scored test into review.
- Phase 10 added responsive navigation, conditional coding, study-circle navigation, dashboard layout, API checks, privacy disclosures and release instructions. The production build, isolated PostgreSQL checks, 33 unit checks and 66 desktop/mobile cases passed locally. Both layouts also passed additional library rename, download, cancellation, delete confirmation and chat resource checks. The first run exposed missing progress navigation on the direct lab route. That link was restored.
- On 23 December, live Gemini checks with synthetic content passed for unrestricted tutoring, document Q&A, embeddings, quick quizzes, roadmap generation, syllabus analysis, multiple-select assessments and written feedback. The existing public deployment passed 18 anonymous route checks, bundle scanning, health and 11 signed-out API checks. Those public checks concern the existing release. They do not exercise the new features with hosted data.

## Release boundaries

The schema upgrade and production promotion must be verified separately. Keep previous migrations and the last healthy deployment. The current release uses Vercel production variables only. Avoid a preview with blank keys. Test data in browser fixtures is isolated from the real application. The new schema, private originals and authenticated actions need a hosted smoke test after the upgrade. OCR legibility and model quality vary by input. Self-study scores are client-managed. Data is currently loaded per account in pages, so large histories need further performance measurement. Existing Java runs in the packaged browser worker without an adjustable heap limit. The worker for TypeScript and JavaScript uses an explicit heap cap. No remote code execution provider was added.

## Hosted release · 23 December 2026

Applied 005 to the existing NEXUS AI project and confirmed all seven hosted verification results. Staged and promoted [the release](https://vercel.com/vanshdeepverma/nexus-ai-study-planner/5a5bHtBfwemGG4i8TxXnG48fcWxm) after migration. The new bundle passed all public smoke checks, desktop and mobile registration screens and Google sign-in handoff. See [production evidence and remaining checks](production-checks.md).
