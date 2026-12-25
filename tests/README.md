# Testing NEXUS AI

Run commands from the project root after `npm ci`.

| Check | Command | Scope |
| --- | --- | --- |
| TypeScript | `npm run check` | Web, API, shared packages and tests |
| Unit and API tests | `npm test` | Vitest tests alongside the implementation |
| Browser journeys | `npm run e2e` | [Playwright specs](e2e) on desktop and phone-sized viewports |
| Database recovery | `bash tests/restore-and-capacity.sh` | Temporary PostgreSQL cluster, backup, restore and access checks |
| Tutor rehearsal | `bash tests/restore-and-capacity.sh tutor` | 60 isolated sessions with simulated model responses |
| Hosted build | `NEXUS_CHECK_AI_MODE=cloudflare node tests/device-release.mjs` | Production-style browser bundle with simulated services |

Install Chromium once with `npx playwright install chromium`. Browser tests use ports 5173 and 5196. [Sample documents](data) support upload and extraction tests. The optional real local model test needs a matching model file as described in the [device guide](../docs/device-ai.md).

The database scripts need PostgreSQL tools, pgbench and pgvector. Use the shell wrapper to create an isolated database. Running [postgres.sql](postgres.sql) against an existing database can change roles, schemas and data.

## External services

The [hosted tutor guide](../docs/hosted-tutor.md) separates live model checks from the local rehearsal. Live calls consume the account’s allowance. [Release checks](../docs/release.md) cover the deployed site, disposable test accounts and sign-in flows. Keep real credentials and test inboxes outside version control.
