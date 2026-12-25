# Release checklist

## Deployment

For the optional [hosted tutor](hosted-tutor.md), apply [migration 007](../supabase/migrations/007_hosted_tutor.sql) after 006 and complete the live checks before switching both AI modes. The default deployment uses on-device AI.

The production website and API share one Vercel Hobby deployment. Use the repository root and Node 24. Leave VITE_API_URL unset. The server entry point is `api/[...path].ts`. Supply VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY for the browser and SUPABASE_URL, SUPABASE_ANON_KEY and WEB_ORIGIN for the API. Use the default device mode on both sides. The [on-device checklist](device-ai.md) supersedes all earlier Gemini checks for the public site. Keep credentials outside source control. The PDF worker import in notes.ts and the font files in vercel.json are both needed at runtime. PDF files above 4 MiB are staged in private storage. Other formats use the direct upload path.

Supabase sends authentication emails through a dedicated Gmail mailbox. Keep its app password only in Supabase SMTP settings. Use the same dedicated mailbox for the sender address and SMTP username. After changing credentials, test both codes. Confirm that the password update returns to a success screen, then check sign-in explicitly. If the project goes back to the Supabase default sender, rebuild with `VITE_LIMITED_MAIL=true` to restore the team-only notice. The health endpoint checks the process only.

### Authentication email templates

Under Authentication → Emails → Templates in the Supabase dashboard, match each subject and HTML body to the table. The HTML files are reference copies. Deploying the website does not update Supabase templates.

| Template | Subject | HTML |
| --- | --- | --- |
| Confirm sign up | Your NEXUS AI confirmation code | [confirmation.html](../supabase/templates/confirmation.html) |
| Reset password | Your NEXUS AI password reset code | [recovery.html](../supabase/templates/recovery.html) |

Publish the code entry forms before switching templates. Use the Supabase `{{ .Token }}` placeholder once per message and keep the subject free of codes. The signup screen uses `verifyOtp` with type `email`. The password recovery screen uses type `recovery`. Recovery sessions stay in memory and never replace a browser login. Existing reset links still use `/reset` and require a valid recovery session.

Test with a fresh alias at a separate mailbox. Record the original folder before opening either message. Check the recipient, sender, reply address, signature and body. Enter the code only in the requesting form. Check both success screens and avoid logging any codes or links. If the screen shows another identity, stop, keep the site out of general distribution and compare only the affected Auth events. Keep all tests separate from existing learners.

If a deployment needs to roll back to a version without code support, switch the two templates back to their previous confirmation links first and allow time for outstanding codes to expire. A Vercel rollback alone cannot change the hosted email templates.

## Live checks before inviting students

- Run `node tests/public-release.mjs` to check the production routes, deployment bundle, frame policy, health check and signed-out API behavior. This check carries no user session.
- For an account isolation check, use two unique authorized test identities. Start with fresh tabs and verify both must log in independently. Enter distinct profile information and tasks. Reload both, then reset one account while the other remains open. Verify that only matching tabs sign out. Sign in with the new password, check both profiles and tasks, and repeat for the second identity. Stop if any unexpected identity appears.
- A fresh tab or a session saved by the old build may require a new login. Refreshing the current tab should preserve its login. A shared browser is still a shared device. Sign out and close all study tabs before handing it to another person.
- Confirm a new email, complete onboarding, reload, edit preferences, log out and sign in again. Test Google in a private window. Request a reset and use the emailed code to change the password.
- Create tasks in two subjects. Toggle one and check the completed count and chart against the local calendar. The weekly view starts on Monday.
- Verify setup asks for name, course, university and semester only. Edit the profile and confirm the other stored columns are unchanged. Ask the tutor a question without selecting any options.
- Attach a DOCX with a subject from the tutor. Verify the answer and section against Read text, edit the subject in the library and reload. Start a new chat and check that the file is detached.
- Upload a small text PDF with a distinctive sentence on a known page. Verify the file opens, ask a question with that PDF selected and check the retrieved pages and answer. Test a second account for isolation. Confirm missing embedding settings produce a configuration error.
- Ask a follow-up, switch modes, start a new conversation and reopen the old one. Generate five questions, submit and reopen results after refreshing.
- Review free hosting, email, and storage limits. Check browser memory, local model availability and privacy requirements for the intended student age groups.

## MVP boundaries

Quiz scores are self-assessed in the browser. They are unsuitable for proctored grading. Active task completion timestamps drive progress, so reopening a task removes its completion from the chart. PDF processing runs synchronously with a 10 MB, 150 page and 200 chunk limit. Scans require external OCR. Large jobs may exceed hosting timeouts. The API checks each model call against [shared limits](../supabase/migrations/006_model_limits.sql). It also rate-limits API requests per user in each server process. Consider a durable worker and paginated UI history before scaling up. AI output and inline citations need human review. The retrieved page list is derived from search results.

## Sign-in options

The web client checks the Supabase project's public auth settings for enabled providers. Google, Apple and GitHub buttons appear only for configured providers. Keep provider secrets in Supabase Auth. The frontend and Express server need none of those secrets.

Copy the callback shown in the Supabase provider panel into the OAuth provider settings. It follows this pattern.

```text
https://<project-ref>.supabase.co/auth/v1/callback
```

Configure the application origin and /app and /reset redirects in Supabase separately. For another project use the callback shown in its provider panel.

- [Google setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) requires a web OAuth client. Use an approved support address that can be shown to users. Keep testing separate from public launch.
- [Apple setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-apple) requires a Services ID and signing credentials. Rotate the web client secret before its six-month expiry.
- [GitHub setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-github) requires a GitHub OAuth app. Connecting a source repository does not enable user login.

Test each enabled provider from a private window. Confirm the return to /app, onboarding, session reload and logout. Check cancellation handling. Password login does not send email. The signup form allows new accounts. Test delivery and use of each code separately in the actual inbox. Browser tests intercept provider endpoints and do not verify live provider consent or email delivery.

## Opt-in integration tests

### Historical cloud integration checks for an eligible separate deployment only

Keep these checks off the public mixed-age deployment. Run the model checks with `node --env-file=apps/api/.env --import tsx tests/live-models.mjs`. These use Gemini quota and local records. To run the deployed browser checks, first provision two new disposable confirmed accounts in Supabase. Use addresses of the form `nxqa-<run>-a@example.com` and `nxqa-<run>-b@example.com` with the same random eight-character lowercase hexadecimal run code. Never use an existing learner. Set QA_RUN to the code, QA_ID_A and QA_ID_B to the corresponding Supabase user IDs, and QA_A and QA_B to their random temporary passwords in a local owner-only environment file outside the repository.

Run the following from the project root, replacing the second env file path. The checks use real storage, Gemini quota and the live app. The generated content varies. Inspect failures before rerunning steps that save data.

```sh
node --env-file=apps/api/.env --env-file=/path/to/qa.env tests/production.mjs profiles upload tutor kit quiz roadmap exam custom lab circle isolation modes history routes staged timeout public logout
node --env-file=apps/api/.env --env-file=/path/to/qa.env tests/production.mjs cleanup
```

For approved mailbox tests add QA_MAILBOX to the private environment file and use its two +test-nxqa-<run>-a and -b aliases. Run the formats, workspace, scripts, analytics, grading, shelf, isolation and readBurst stages as needed. The readBurst stage issues exactly 50 simultaneous task reads across the two users. Cleanup verifies the expected users and removes their test PDFs and other private originals. After that, remove the two disposable Auth users through Supabase and discard the temporary credentials. Never run this on accounts that contain real student data. The public Google check stops at Google's account chooser. Inbox delivery and completion of Google consent need a separate manual check.

## Learning workspace upgrade

1. Check that the target project already has migrations 001 through 004. Preserve the existing deployment URL and record a rollback target. The existing website can run against the expanded schema.
2. Apply [005_learning_workspace.sql](../supabase/migrations/005_learning_workspace.sql) once in the correct project. It uses a transaction. It expands the permitted study record types, adds document metadata, installs two triggers, adds a private bucket and grants authenticated users a thread-removal function subject to their own row policies. No existing records are deleted by applying it. Run [verify_workspace.sql](../supabase/verify_workspace.sql) and check that every field is true.
3. Apply [006_model_limits.sql](../supabase/migrations/006_model_limits.sql) after 005. Confirm all five fields in [verify_model_limits.sql](../supabase/verify_model_limits.sql). AI requests fail closed if the shared counter is unavailable. Build with the production configuration only after verification. Check the site with `node tests/public-release.mjs`. That check only exercises public pages and signed-out requests.
4. With authorized disposable accounts, verify the new profile remains empty, then upload a document, confirm that repeat uploads reuse its ID, approve a corrected topic, ask the tutor, save a resource, take a custom test and review one miss. Check that an unrelated user cannot open the first account's files or history. Confirm the pre-existing exam, code recovery and OAuth routes still work.
5. If necessary, restore the previous Vercel deployment. Retain the additive schema and learner data. Never run the disposable PostgreSQL suite on Supabase.

Local verification uses `bash tests/check-phase.sh 10 tests/e2e/learning-flow.spec.ts tests/e2e/lab.spec.ts`, `npm run build`, `npm run e2e -- --workers=4` and `npm audit --omit=dev`. The optional `node --env-file=apps/api/.env --import tsx tests/live-evolution.mjs` and its `--assessment` mode consume the configured Gemini quota with synthetic inputs.
