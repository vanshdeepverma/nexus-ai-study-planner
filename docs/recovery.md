# Recovery and capacity

Use [the device release checklist](device-ai.md) for the mixed-age site. Any Gemini capacity notes below describe the previous cloud release.

## Source

Use a private local Git bundle or private repository containing only source files, package lock, migrations, tests and templates. Preserve an independent copy outside the development computer. Keep production environment settings and any database export separate from source.

## Database drill

Run `bash tests/restore-and-capacity.sh` with PostgreSQL, pgvector, pgbench and standard PostgreSQL utilities available. It creates a new private, socket-only cluster, applies all migrations, seeds isolated records, exports a custom-format archive and restores a second database. It validates per-account access after restore, including a vector search and storage metadata. It then runs one transaction from each of 60 local database clients. Each creates a distinct profile, document, excerpt, chat turn and task, completes the task and requests one text and one embedding reservation. A separate pass checks each identity's row visibility. A rollback-only fixture also tests document and user cleanup using a local Auth role with no study-table delete permission. This is a policy and database rehearsal. It does not copy production data, store real uploaded file bytes or call Gemini.

## Live recovery before broad release

- The current free project has no scheduled backups. Agree on a retention period, a recovery owner, a secure destination and how much recent work may be lost before inviting a class.
- Use [Supabase backup guidance](https://supabase.com/docs/guides/platform/backups) for a supported export. Protect database credentials, exports and any authentication data. Database dumps include Storage metadata only. Back up the contents of private buckets separately and keep a manifest of object keys, owners, lengths and file checksums.
- Rehearse in an isolated project with outbound messages disabled. Check all migrations, policies, account IDs, row counts, tutor retrieval, owner downloads and cross-account denials. Record recovery time and compare object hashes. Never run tests/postgres.sql against a hosted database.
- Keep the previous deployed version available for application rollback. A Vercel rollback cannot recover lost student data.

## Capacity

The shared limiter counts API-initiated model calls for the NEXUS project. A rolling minute allows 15 generation calls or 100 embedding batches, with per-account ceilings of 12 and 40 respectively. The daily budgets are 500 and 1,000. They reset at midnight Pacific time, matching [Gemini quota accounting](https://ai.google.dev/gemini-api/docs/rate-limits). An OCR upload also takes a generation call. Each batch of up to ten document chunks makes one embedding request. Written assessment marking can use several generation calls. Failed provider calls conservatively retain their reservations. Check AI Studio before changing these ceilings.

Overflow receives HTTP 429 with Retry-After. There is no queue. Model token limits, calls from outside the deployed API, prior same-day usage, direct calls to the authenticated reservation function and provider availability can make capacity differ from these estimates. The counter holds an account ID, timestamp and use category only. Expired rows are cleared on later calls of that category. Provider-side 429 responses remain possible.

For a simultaneous class of 50, even one text request per person needs at least four request windows. At 500 requests a day, ten per learner would exhaust the entire daily allowance. Stagger signups, reserve headroom for password resets and check [Supabase Auth limits](https://supabase.com/docs/guides/auth/rate-limits) for shared campus IP addresses. Confirm eligibility under the [Gemini API terms](https://ai.google.dev/gemini-api/terms) and [Vercel Hobby terms](https://vercel.com/legal/terms). The free configuration is unsuitable for unrestricted worldwide public use. Google restricts Gemini API clients likely to be accessed by minors, limits the regions where clients may operate and requires paid services in the EEA, Switzerland and UK. Keep API inputs free of personal, confidential and sensitive information. The current site does not implement geographic or age controls. Vercel Hobby is intended for personal, noncommercial use. No paid plans were activated.
