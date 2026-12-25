# NEXUS AI

[![Validate NEXUS](https://github.com/vanshdeepverma/nexus-ai-study-planner/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/vanshdeepverma/nexus-ai-study-planner/actions/workflows/check.yml)

NEXUS AI is a study planner and tutor that turns course materials into practice questions and a revision schedule. Upload your notes, ask about a passage, then use the questions you missed to decide what to study next.

**[Open NEXUS AI](https://nexus-ai-study-planner.vercel.app)** · [Try a three-question quiz](https://nexus-ai-study-planner.vercel.app/#practice) · [Run locally](#run-locally) · [Feature guide](docs/features.md)

[![NEXUS AI home page with links to the tutor, library, practice quizzes and study planner](docs/images/nexus-home.png)](https://nexus-ai-study-planner.vercel.app)

## Try a study session

The homepage quiz works without an account or a model download. To try the full workspace, sign in and follow this example.

1. **Upload** the [two-page pendulum lab](tests/data/Pendulum-lab.pdf) to your Library. Give it the subject *Physics*.
2. **Find the evidence.** In AI Tutor, select the document and search your notes for `Juniper`. Page 2 records 17 complete cycles in 34 seconds.
3. **Check your reasoning.** Work out the period and frequency. With a tutor model enabled, try asking “Why do we divide the time by the number of cycles to get the period?”

<details>
<summary>Show the calculation</summary>

One cycle takes 34 ÷ 17 = **2 seconds**. Frequency counts cycles per second, so 17 ÷ 34 = **0.5 Hz**. Page 1 explains why these values are reciprocals.

</details>

## Learning tools

| Tool | What you can do |
| --- | --- |
| Library | Search PDFs, Office documents, OpenDocument files and text. Extract English text from images in the browser. |
| AI Tutor | Ask about any topic, choose a teaching style, attach a source and save a useful answer. |
| Syllabus and planner | Review a syllabus draft, set deadlines and build a subject roadmap. |
| Practice and revision | Take timed assessments, identify weak topics and revisit missed questions with spaced repetition. |
| Coding Lab | Run Java, JavaScript and TypeScript exercises in the browser and save your work. |
| Study circles | Join by invitation and share a nickname and XP with other members. |

## Architecture

NEXUS uses TypeScript across an npm workspace. The React client calls an Express API. Supabase handles authentication, PostgreSQL data and private file storage. The API uses the learner’s session so database access policies apply to each request.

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

Open [the local app](http://localhost:5173) and try the homepage quiz. Check [API health](http://localhost:4000/api/health) separately. The homepage works without credentials. Sign-in and saved work require Supabase.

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

[On-device AI](docs/device-ai.md) is the default. The tutor runs Qwen 2.5 0.5B Instruct in the browser through WebAssembly. Learners can opt into a one-time download of about 491 MB or select a matching local model file. **Search my notes**, the homepage quiz and objective questions based on documents work without a model.

The optional [hosted tutor](docs/hosted-tutor.md) uses GPT-OSS 20B on Cloudflare Workers AI. It sends the question and selected context to Cloudflare. Other AI study tools still run locally. Live capacity testing and the hosted rollout are pending.

Set both AI mode variables to `device` or both to `cloudflare`. Hosted mode also requires `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` on the server. See [the API environment template](apps/api/.env.example) for all settings.

## Verify changes

```sh
npm run build
npm test
npx playwright install chromium
npm run e2e
```

The [GitHub Actions workflow](.github/workflows/check.yml) runs the build, unit tests and browser tests on pushes and pull requests. Unit tests live alongside the code. The [browser suite](tests/e2e) uses local servers and intercepted test services. For database isolation, capacity and optional live model tests, follow the [testing guide](tests/README.md).

## Operations

- [Deploy the web app and API](docs/release.md)
- [Check recovery and capacity](docs/recovery.md)
- [Review release history and known limitations](docs/production-checks.md)
- [Read the original implementation plan](docs/implementation-plan.md)
