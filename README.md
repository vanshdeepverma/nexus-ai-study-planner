# NEXUS AI

A study planner that connects course materials, tutoring, practice and revision. Upload a chapter, ask about a passage, turn the answer into study notes and use missed questions to plan your next review.

[Open NEXUS AI](https://nexus-ai-study-planner.vercel.app) · [Feature guide](docs/features.md) · [Setup](#run-locally) · [Release checklist](docs/release.md)

## What learners can do

- **Study from documents** with private uploads, text extraction, search and page references.
- **Ask the tutor** about any topic, choose a teaching style and save useful answers.
- **Prepare for exams** with syllabus-based practice, timed assessments and Java, JavaScript or TypeScript exercises.
- **Plan revision** around weaker topics, spaced reviews, study time and upcoming deadlines.

## Repository map

| Path | What lives here |
| --- | --- |
| [apps/web](apps/web) | React, Vite and Tailwind UI, local inference, OCR and coding workers |
| [apps/api](apps/api) | Express API, Supabase authentication, document processing and tutor streaming |
| [packages/shared](packages/shared) | TypeScript schemas, search, learning algorithms and assessment logic |
| [api](api) | Vercel entry point that loads the Express application |
| [supabase](supabase) | Ordered migrations, access checks and authentication email templates |
| [tests](tests) | Browser journeys, sample documents, database drills and release checks |
| [docs](docs) | Feature guides, model configuration, deployment and recovery |
| [.github/workflows](.github/workflows) | Build, unit tests and browser checks for pushes and pull requests |

## Run locally

Use Node.js 24 and npm. Run all commands from the repository root.

```sh
git clone https://github.com/vanshdeepverma/nexus-ai-study-planner.git
cd nexus-ai-study-planner
npm ci
npm run dev
```

Open [the website](http://localhost:5173) or [the API health check](http://localhost:4000/api/health). The landing page runs without credentials. Sign-in and saved work require Supabase.

### Configure accounts and storage

1. Use a development Supabase project. For a fresh database, apply [migrations 001–007](supabase/migrations) in numeric order. On existing projects, check which migrations have already run.
2. Create the local environment files from the examples. The commands below preserve existing files.

   ```sh
   cp -n apps/web/.env.example apps/web/.env.local
   cp -n apps/api/.env.example apps/api/.env
   ```

3. Set the matching project URL and publishable or anon key in both files.

   | Setting | Browser | API |
   | --- | --- | --- |
   | Supabase URL | `VITE_SUPABASE_URL` | `SUPABASE_URL` |
   | Public key | `VITE_SUPABASE_ANON_KEY` | `SUPABASE_ANON_KEY` |
   | AI mode | `VITE_AI_MODE` | `NEXUS_AI_MODE` |

4. Enable email signup and confirmation. Set the development site URL to `http://localhost:5173`, allow `http://localhost:5173/app` and `http://localhost:5173/reset`, and configure the [code templates](supabase/templates). See [sign-in options](docs/release.md#sign-in-options) for OAuth.
5. Restart the development servers. Sign up, verify your email and complete your profile.

**Keep secrets out of Git.** All `VITE_` variables are public. Store server tokens only in private API environment variables. Configure OAuth and email credentials in Supabase. The application uses the signed-in learner’s credentials for database access.

## AI modes

| Mode | Tutor | Other study tools |
| --- | --- | --- |
| [`device`](docs/device-ai.md) · default | Optional local Qwen model or keyword search | Local processing |
| [`cloudflare`](docs/hosted-tutor.md) · optional | Hosted GPT-OSS 20B without a tutor model download | Local processing |

Use the same mode for the browser build and API. The hosted tutor requires a server-side Cloudflare token and account ID. Its live validation and rollout are pending. Keyword search works without model access.

## Verify changes

```sh
npm run build
npm test
npx playwright install chromium
npm run e2e
```

Unit tests live alongside the code. The [browser suite](tests/e2e) uses local servers and intercepted test services. For database isolation, capacity and optional live model tests, follow the [testing guide](tests/README.md).

## Operations

- [Deploy the web app and API](docs/release.md)
- [Check recovery and capacity](docs/recovery.md)
- [Review release history and known limitations](docs/production-checks.md)
- [Read the original implementation plan](docs/implementation-plan.md)
