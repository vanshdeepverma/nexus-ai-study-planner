# NEXUS AI

A study planner that uses your course materials and quiz results to decide what to review next.

**[Open NEXUS AI](https://nexus-ai-study-planner.vercel.app)** · [Try a quiz](https://nexus-ai-study-planner.vercel.app/#practice) · [Run locally](#run-locally) · [Documentation](docs/README.md)

[![Validate NEXUS](https://github.com/vanshdeepverma/nexus-ai-study-planner/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/vanshdeepverma/nexus-ai-study-planner/actions/workflows/check.yml)

[![NEXUS AI home page with links to the tutor, library, practice quizzes and study planner](docs/images/nexus-home.png)](https://nexus-ai-study-planner.vercel.app)

## From notes to revision

- **Find an explanation.** Ask the tutor a question or search a document for the original passage and page number. The library accepts PDFs, Office documents, text files and images.
- **Test what you remember.** Turn a syllabus into practice questions, take a timed assessment or run Java, JavaScript and TypeScript exercises in the browser.
- **Choose what to study next.** See which topics caused the most trouble. Plan around an exam date and revisit missed questions with spaced repetition.

The [three-question demo](https://nexus-ai-study-planner.vercel.app/#practice) works without signing in or downloading a model.

<details>
<summary><strong>Try the document search with a sample physics lab</strong></summary>

1. Sign in and upload the [pendulum lab](tests/data/Pendulum-lab.pdf) to your Library.
2. Open AI Tutor, select the lab, choose **Search my notes** and enter `Juniper`.
3. Page 2 reports 17 complete cycles in 34 seconds. What are the period and frequency?

Each cycle takes 34 ÷ 17 = **2 seconds**. The frequency is 17 ÷ 34 = **0.5 Hz**. Page 1 explains why these values are reciprocals.

</details>

## How it works

The [React client](apps/web) and [Express API](apps/api) share [TypeScript modules](packages/shared) for search, assessment and scheduling. [Supabase](supabase) handles sign-in, PostgreSQL and private file storage.

| Feature | Implementation |
| --- | --- |
| [Document search](packages/shared/passages.ts) | BM25 ranks passages in the selected document and keeps the page numbers. Search works without a model. |
| [Review schedule](packages/shared/learning.ts) | A missed review returns the next day. Consecutive correct reviews extend the interval up to 30 days. |
| [AI tutor](docs/device-ai.md) | The default tutor runs Qwen 2.5 0.5B Instruct in a browser worker. The optional model download is about 491 MB. |

The [Cloudflare tutor](docs/hosted-tutor.md) is an optional server configuration. Live capacity testing and rollout are pending.

## Run locally

Use Node.js 24 and npm. Run all commands from the repository root.

```sh
git clone https://github.com/vanshdeepverma/nexus-ai-study-planner.git
cd nexus-ai-study-planner
npm ci
npm run dev
```

Open [localhost:5173](http://localhost:5173) for the demo. To sign in and save work, [configure Supabase and the AI mode](docs/README.md#accounts-and-storage).

## Development

Run `npm run build` to check types and build the app, then `npm test` for unit and API tests. The [testing guide](tests/README.md) covers browser tests, database isolation and optional model checks.

[Feature guide](docs/features.md) · [Contributing](.github/CONTRIBUTING.md) · [Deployment](docs/release.md) · [Release history](docs/archive/production-checks.md)
