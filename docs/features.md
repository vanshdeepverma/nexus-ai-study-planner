# Learning tools

## Profile and tutor

Setup collects name, course, university and semester. The original schema requires a nonempty list and a goals value. New rows use a neutral placeholder and an empty string. The dashboard ignores these legacy settings and counts completed tasks. Edits preserve stored values. Subject suggestions come from the current learner’s activity.

Ask the tutor any question, or attach a document with an optional subject. Selectable-text PDFs support up to 10 MB and 150 pages. DOCX, PPTX, XLSX, OpenDocument and UTF-8 text files support up to 4 MB. New Office, text and image uploads save the original in a private bucket. Older non-PDFs can download their extracted text only. PNG and JPEG up to 4 MB use on-device English OCR. Images, layout and formulas may be missing. Files with more than 200 indexed sections need splitting. Existing PDFs can be labeled from the library. Labels use owner-scoped material records keyed by `source:<document id>`, separate from generated kits.

## Personal workspace

[Migration 005](../supabase/migrations/005_learning_workspace.sql) adds the personal workspace. See the [release checklist](release.md) for later migrations and deployment steps.

Set optional interests, goals, degree and practice focus in Profile. The dashboard uses saved records and manually logged study minutes. Start a syllabus from a private document or by hand. Check and approve the draft before it feeds practice and planning. Use the topic actions for tutoring, quizzes or dated revision. Profile context in chat is optional. Saved chat outputs remain as study resources if the conversation is removed.

Practice & Quizzes offers quick quizzes and configurable assessments with seven formats. Objective items compare answer sets. Written answers and code get model feedback. Custom test time limits are enforced in the browser. Use Save draft for cross-device recovery. Session drafts in this tab are keyed by account. These are learning tools and aren't for proctored scoring.

The Coding Lab uses the existing Java compiler and a separate QuickJS worker for JavaScript and TypeScript. TypeScript removes type annotations. Inputs are limited to 4,096 characters and source to 12,000. QuickJS has a 16 MiB heap, a two-second guest limit and an eight-second worker watchdog. Java has a 30-second watchdog. Browser support and the bundled runtime determine Java memory behavior. Each completed run saves source, input and output to the learner account. Do not enter secrets.

## Roadmaps and revision

Open Learning to review missed questions, create a subject roadmap, take a timed practice exam or run Java in the browser. The Java runtime is copied from the installed WebAssembly package during development and build. Exam drafts stay on the current browser until submission. The timer continues while away. Reopen a timed-out exam on that browser to submit its saved answers. The browser model estimates coding marks from the rubric and submitted code. Scores are for practice only.

Study kits and document-based exams use sections from the selected document locally. Study circles are optional and share a nickname and XP snapshot with members. Treat invite codes as private.
