# Release checks · December 2026

These results describe individual releases. For current deployment steps, see the [release checklist](../release.md).

[Production site](https://nexus-ai-study-planner.vercel.app) · [December 22 release](https://vercel.com/vanshdeepverma/nexus-ai-study-planner/2rqaRo5rdJrBVNkzWhFcadwyLT7P) · [December 21 release](https://vercel.com/vanshdeepverma/nexus-ai-study-planner/BG9nYeEQf8hu7hRiZJeFbrTedYUc) · [December 20 release](https://vercel.com/vanshdeepverma/nexus-ai-study-planner/2AEURf9W1VPpdeWW4ifruMtrPTJF)

## Hosted tutor preparation · December 24

Supabase migration 007 ran on the NEXUS project. The live database confirmed the reservation function is available to authenticated learners and denied to anonymous callers. Direct reads of the usage table are denied to learners and row security is on. The migration reads no learner work.

The 60-session rehearsal used the NEXUS HTTP API and disposable PostgreSQL with simulated Supabase transport, sign-in and model output. All 60 received reservations, completed streaming and saw just their own correct answer for a shared thread ID. This result measures the test harness. A live model quality check and the [60-session Cloudflare test](../hosted-tutor.md) are pending before rollout.

## Live device release · December 23

[Production deployment](https://vercel.com/vanshdeepverma/nexus-ai-study-planner/BU9LQPaf11YQHoSaXQ2q17hZHqxY) was promoted on the existing free project. The live API reported device mode. Read-only verification covered 18 routes, the browser model runtime, OCR resources and authentication rejection on all 11 protected API endpoints. Desktop and phone-sized checks verified protected navigation and sign-in pages. Google stopped at the account chooser.

The final build passed 48 unit tests and 69 browser checks. The duplicate full model run on a phone-sized viewport was skipped. The real-model and local OCR checks used synthetic coursework in Chromium. Legacy cloud regression cases used test HTTP fixtures. Objective practice now derives answers from exact passage wording. Academic accuracy, a class of 50+ live devices and underage-user privacy safeguards have not been certified.

The [on-device edition](../device-ai.md) uses an optional verified local model. The previous cloud results below are historical. The current default server mode declines hosted model requests even when a legacy key remains present. This change needs no new Supabase migration. A local PostgreSQL restoration and 60 simultaneous isolated transactions passed. Separately, 60 concurrent authenticated test uploads exercised the real API against simulated storage and authentication. Test traffic never used an existing learner account.

A local production-mode build downloaded the model directly from its pinned URL, verified it, answered a study question, saved it to the test account and cancelled an assessment. A separate test blocked external requests and verified generation from a local file. On-device English OCR passed using a generated lab image. The model can still produce errors. Large inputs, student privacy safeguards and access across device types require further review before unrestricted invitation.

## Previous cloud decision

Hold an unrestricted launch for 50+ learners. The free generation allowance cannot serve 50 simultaneous prompts. The intended audience is worldwide. The [Gemini API terms](https://ai.google.dev/gemini-api/terms) require paid service for users in the UK, EEA and Switzerland, restrict services likely to be accessed by anyone under 18, limit availability to supported regions and restrict use of personal or sensitive content on the unpaid service. The site is still reachable. No new age or location controls were deployed. Resolve eligibility, capacity and recovery before widening access.

## Live release checks on December 23

[Previous cloud deployment](https://vercel.com/vanshdeepverma/nexus-ai-study-planner/EmM4a4Bj2DVor4qZBwLfveSw6aEy) · [Recovery and capacity notes](../recovery.md)

The run used two new aliases in the dedicated NEXUS inbox, two unrelated disposable Supabase identities and synthetic coursework on the real site. Earlier results below are dated history. No existing student profile was used. Checks spanned the starting deployment, the capacity update and the final tutor retry fix.

| Area | Result |
| --- | --- |
| Google | Google Cloud showed External and In production. The support field used the NEXUS group. Verification centre indicated no sensitive or restricted scopes requiring verification. App branding still awaits verification. The browser stopped at the account chooser by request. |
| Email and recovery | Both signup and both recovery codes had Inbox labels, the dedicated sender and no personal address in the visible sender or body. Each confirmation succeeded. Both reset forms matched their intended address, both new passwords worked and the old pairs were rejected. Delivery to another mailbox was excluded by request. |
| Ownership | Two separate desktop and mobile sessions began with blank onboarding, then saved distinct profiles, preferences and tasks. Photo save, reload and removal passed. Both accounts retained the right dashboard, profile and task after reset in two Chrome tabs. Reloading one and signing it out left the second logged in. Neither displayed the other's name or task. Checks across eight private tables returned no cross-account rows for the test pair. |
| Files | PDF, 5 MiB staged PDF, DOCX, PPTX, XLSX, ODT, text and PNG passed. Checks included original bytes, rejection of cross-user downloads, a known OCR label and two numeric values, duplicate reuse, invalid-PDF rejection and empty upload staging. The test files were cleaned up before changing passwords. |
| Study | Live quizzes scored 3/5 for both learners. History, retakes, missed questions, review progress, suggested roadmap and completion passed. The syllabus was parsed, edited and approved. A draft was recovered on a separate login, submitted for 0.5/2 with 50% accuracy, and the revision appeared on the planner. Study logging and saved coaching passed. |
| Exams and lab | Java paper, saved answers, timeout, coding feedback (11/60 combined score), custom PDF paper, private study circle join and leave with limited nickname and score results, Java execution and debugging handoff, JavaScript and TypeScript execution and saved work passed. |
| Tutor | All seven modes completed. A PDF response cited the source and returned 0.5 Hz, then four cycles for eight seconds. History, generated study kit, flashcards, mind map, questions, revision, saving a resource and deleting its source chat passed. A live grading request recognized one equivalent and one incorrect answer. |
| Failures and fixes | Updated stale test selectors and made draft checks wait for the form. A retained draft passed a fresh independent login. A network error after a persisted answer led to request-specific stream recovery. An upstream busy response led to one metered retry before the first visible fragment. Partial answers are never replayed. Local fault injection tested both. Provider interruptions can still require a manual retry. |
| Capacity | 50 simultaneous live task reads under two identities returned only their own tasks. Median 470 ms, p95 873 ms, maximum 879 ms in a single sample. All 50 local clients created separate profiles, saved and completed their tasks. The restored database enforced visibility for each identity and accepted 15 generation and 50 embedding reservations. This did not simulate 50 unique end-to-end sessions. |
| Safety checks | Migration 006 was applied after a conflict check. All five [hosted permission checks](../../supabase/verify_model_limits.sql) passed. Backup restore with synthetic rows in a separate local database passed. Supabase's Backups screen showed no scheduled project backups on the free plan. |
| Engineering | Production build, 37 unit tests and 66 local browser tests passed. The full browser run preceded the final server-only retry fix. Vite flagged the lazy tutor bundle above 500 kB. The production dependency audit reported zero known vulnerabilities. The final deployment passed 18 public routes, 14 scripts, health, 11 signed-out API denials, desktop and mobile login controls, Google handoff, signed-in PDF tutoring, grading, resource retention and row isolation. |

### Test cleanup

Removed both testers’ files, checked that the old passwords no longer worked and signed out the new sessions. The Supabase bulk deletion dialog did not complete. The local Auth role test passed without changing permissions, so the reason for the console failure is unresolved. Followed [Supabase user management guidance](https://supabase.com/docs/guides/auth/managing-user-data) for direct deletion using both exact email and ID pairs. The transaction required zero stored files, the two expected test profiles, four tasks and nine document records. It checked that the test rows were removed from all nine private tables and rolled back on any mismatch. The transaction succeeded and a refreshed user list confirmed both aliases were gone. No other accounts were removed.

## Learning workspace · December 23

[Earlier deployment](https://vercel.com/vanshdeepverma/nexus-ai-study-planner/5a5bHtBfwemGG4i8TxXnG48fcWxm) was promoted on the existing free project. The previous production target was `nexus-ai-study-planner-4g0cefbt6-vanshdeepverma.vercel.app`.

- The hosted preflight found nine existing tables with row security and the five original study record types. Applied migration 005 in the Supabase SQL editor with a five-second lock timeout. All seven fields in the [read-only verification](../../supabase/verify_workspace.sql) were true. No existing student rows were read for that check or removed by the migration.
- The local build passed. Vite flagged the lazy tutor bundle above 500 kB. The local PostgreSQL ownership suite, 33 unit checks and 66 browser checks passed. Desktop and mobile used isolated accounts and HTTP fixtures. The production dependency audit reported zero known vulnerabilities.
- Verified Gemini with synthetic prompts and local samples for chat, retrieval, embeddings, quiz generation, syllabus parsing, planning, custom assessments and grading. Browser tests covered Java, JavaScript, TypeScript, the script execution deadline and unavailable host globals.
- Stage verification loaded the syllabus route and received a 401 on an unauthenticated assessment request. The Vercel CLI provisioned an automation credential during staging. It was revoked before promotion. The project had zero automation credentials afterward and its SSO settings were unchanged.
- After promotion, `node tests/public-release.mjs` passed 18 routes, 14 script assets, public output screening, health, and 11 signed-out API routes. `node tests/public-browser.mjs` confirmed redirects for four private pages, visible login, signup and reset controls at two viewport sizes, and the Google sign-in handoff. No account was selected.
- Later checks on December 23 are recorded above.

## Account isolation · December 22

The previous build reproduced a shared login in a second tab in a local two-user test. The exact cause of the earlier reported dashboard cannot be established from that test. The [isolation release](https://vercel.com/vanshdeepverma/nexus-ai-study-planner/FPDJbBfkmuQRk2NQvYx1EfgUKfqv) separates normal new-tab sessions, verifies the signed-in user and checks ownership before showing data. The app ignores older browser-wide sessions and old exam drafts that lack an account identifier. Finish an exam before refreshing an old tab. Sign out before sharing a device.

- Two fresh aliases of the dedicated sender mailbox registered on production. Both received confirmation and reset codes. This run measures same-mailbox delivery. The earlier independent Gmail test is recorded below.
- Each started with blank onboarding and saved distinct profile values and tasks. Both stayed isolated across reloads. Each reset ended at a confirmation screen, signed out the affected account's other tab and left the unrelated profile visible only in its own tab.
- One initial attempt in a previously signed-out tab remained on login. Using Back to login after recovery, both new passwords opened the appropriate dashboard. Each profile and task matched after a reload. Both accounts were signed out. Their test records remain. No existing learner was used in the test.
- All 60 local browser cases on the isolation release passed. The disposable PostgreSQL checks passed. A fresh review of hosted administrative logs was unavailable.

## December 22 checks

| Check | Evidence |
| --- | --- |
| Baseline | Both branded link templates were live. Both messages landed in Spam with Gmail's message similarity warning. The signup link showed an expired or used notice. Password login reached blank onboarding. |
| Previous recovery flow | After password submission the browser showed an unexpected learner name. The Supabase Auth log recorded a successful user update for the test alias at 02:02:12 IST. The test ID updated at that time and no other ID showed an update in the seven-minute window. The audit table contained no rows. Browser access review prevented matching the displayed session to an account. No cause was established. |
| Release | Vercel reported the new production deployment ready. Both Supabase templates were saved, reloaded and matched the code-only versions. Existing recovery links and new codes use isolated sessions. Successful recovery now ends on a confirmation screen. |
| New mail | Used another fresh alias in the same independent Gmail mailbox. Both messages had the Inbox label while unread. No filters, allowlists or manual moves were used. Both displayed the NEXUS sender, gmail.com as mailing and signing domain, and TLS. The visible sender details and bodies showed neither a personal sender address nor a separate Reply-To. |
| Code redemption | An isolated local production build connected to live Supabase accepted both codes for that alias. It showed Email confirmed and Password updated. No dashboard opened. The deployed browser session and subsequent login were not tested in this run. Both new test identities remain in Supabase with no study profiles entered by the tester. |
| Regression | Production build, 16 unit tests and 48 desktop/mobile checks passed. These include verification failure, wrong recipient, changed identity, existing sign-in, older links and password-update handling. The local app bundle scan found no Gmail address. |

## December 21 checks

| Check | Evidence |
| --- | --- |
| Signup and recovery | Two fresh aliases at a Gmail account separate from the sender. Both signups opened blank onboarding after confirmation. Both password resets succeeded, followed by a fresh login and logout. No study profile was filled in. The two test identities remain in Supabase. |
| Delivery | Both initial confirmations, one requested resend and both reset messages landed in Spam. Gmail attributed this to similarity to previously flagged messages. No mailbox filters or spam classifications were changed. |
| Published guidance | Signup, resend and password reset now tell the learner to look for NEXUS AI in Spam or Junk. The production bundle includes the new guidance. This does not change inbox placement. |
| Identity | The recipient saw NEXUS AI and the dedicated Gmail sender. Gmail listed gmail.com for mailing and signing. No personal sender or separate Reply-To was visible. The test recipient appeared in To as expected. |
| Template verification | Supabase saved and previewed the two branded templates. The second signup, explicit resend and recovery email still used the previous subject and body. The production Auth Hooks page listed no custom hook. Actual delivery of the new copy remains unverified. |
| Live deployment | Fifteen public routes loaded and denied framing. The health endpoint returned 200 and all seven protected routes rejected signed-out requests. A scan of 25 public responses found no hardcoded Gmail address. Email and Google were enabled. |
| Regression | The production build, 14 unit tests, 38 browser tests, isolated PostgreSQL policy checks and 12 live Gemini checks passed. The model checks used local sample material. The production dependency audit reported zero known advisories. |

## December 20 checks

The earlier run used two disposable users created through Supabase with confirmed test addresses. These did not receive email. The run covered two releases, with the final release fixing PDF processing. The two test users and their PDFs were removed. Supabase showed the two original users afterward.

### Results

| Check | Evidence |
| --- | --- |
| Public site and sign-in | Eleven routes returned HTTP 200 and denied framing. Google opened its account chooser. Google Cloud showed External and In production, with the group address selected. No fresh Google consent flow was completed during this run. |
| Mobile and desktop | Two simultaneous isolated Chromium contexts at 390 and 1440 pixels logged in, completed blank onboarding and persisted separate profiles, preferences and tasks. Returning logins took about 3–5 seconds for the pair. Logout blocked direct dashboard access. |
| Account data | Photo upload, reload and removal passed. Eight private tables returned only the signed-in test user's rows. A signed PDF download matched the original bytes. The other user's private download failed as expected. |
| Learning | Two concurrent Gemini quizzes returned five questions each. Deliberate mistakes produced 3/5, with missed questions queued for review. Completing a review persisted after reload. History, retake controls, missed-question practice, suggested roadmap topics and completion passed. |
| Tutor and library | All six tutor modes returned saved responses. The pendulum experiment had 17 cycles in 34 seconds. The tutor returned 0.5 Hz, cited retrieved pages and answered a follow-up about four cycles in eight seconds. Conversation history reopened. Both small and 5 MiB PDF paths passed, with empty staging afterward. An invalid PDF was rejected. |
| Study kit | Generated notes, flashcards, mind map, questions and revision sheet opened and persisted. A test initially looked for the generate button before the page loaded. After fixing that wait, generation and a separate reload test passed. |
| Exams and coding | Java paper showed 40 MCQs and two coding problems. Reload retained answers. One correct MCQ and one full-credit solution yielded 11/60 with other items blank. Automatic submission after one minute persisted. The three-question PDF exam, Java output checks, saved code and debugging handoff passed. |
| Social features | The pair joined a private circle, refreshed XP, verified that results contained only nicknames and points, and left. |
| Engineering | Production build, 14 unit tests and 28 browser checks passed. Local database policy tests passed. The production dependency audit reported zero known advisories. Seven signed-out API calls returned HTTP 401. Public build checks found no configured Gemini key or Gmail address. These are functional checks, not an independent security audit. |

## Fixes published

- Explicitly package the PDF.js worker. The original deployment incorrectly rejected a valid file as corrupt.
- Scope circle and retry caches and study writes to the current account. Report storage failures for unsaved exam drafts.
- Have Socratic mode ask a question before revealing the solution. Verify with a real model call.
- Add browser security headers, disable API caching and explain current email delivery limits.

## Email delivery · 21 December 2026

Replaced the rejected SMTP credentials with a dedicated Gmail app password in Supabase. A fresh signup through the public Auth client and a reset from the deployed website both reached a test alias in that mailbox. Both messages showed the NEXUS sender. The owner's address did not appear in the displayed details or message bodies. The confirmation link opened blank onboarding. The recovery link opened the password form, and a fresh login with the new password succeeded. The test account was signed out without filling in a study profile.

## Before broad distribution

1. Test email placement at additional consenting mailboxes without filters or manual reclassification. See the [release checklist](../release.md) for template setup.
2. Google’s handoff is verified. A full external consent test remains outside the authorized scope. Brand verification is pending. Apple and GitHub are disabled.
3. Review [Gemini limits](https://aistudio.google.com/rate-limit), provider terms and the [capacity notes](../recovery.md). The free project showed 15 generation calls per minute and 500 per day. The shared limiter is live. Large classes need staggered AI use or more capacity. Test real peak traffic with distinct consenting users before broad distribution.
4. Arrange an independent protected backup of the live database and Storage and rehearse a separate restoration. The isolated restore did not access the live dataset. Confirm the learner audience and hosting eligibility.
5. Keep a private versioned copy of the source and migrations outside the development computer. The verified local Git bundle excludes credentials, ignored files and test results.
