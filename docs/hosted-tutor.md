# Hosted tutor setup

The online tutor uses [GPT-OSS 20B on Cloudflare Workers AI](https://developers.cloudflare.com/workers-ai/models/gpt-oss-20b/). Learners ask questions in NEXUS with no model download or separate Cloudflare login. Other study tools still use the local model. Search, saved work and local English OCR work independently of cloud AI availability.

## Capacity and privacy

Choose **Workers Free** and leave prepaid credits and paid upgrades off. The [free allowance](https://developers.cloudflare.com/workers-ai/platform/pricing/) is 10,000 neurons per account per UTC day. For GPT-OSS 20B, 1,000 input tokens and 300 billed output tokens use about 26.36 neurons, or roughly 379 such calls a day. Real usage varies with reasoning, languages, documents and answer length. At that example size, 50 learners asking seven questions each would use about 9,227 neurons. The [default model rate](https://developers.cloudflare.com/workers-ai/platform/limits/) is 300 requests a minute. This is a ceiling. Latency, congestion, regional access and shared capacity all affect availability.

The NEXUS server checks the learner's Supabase session and ownership. It reserves up to 3 requests per minute and 10 per UTC day per learner, with 90 per minute across NEXUS. A cancelled or failed upstream call can count towards these limits. At capacity, keep the draft and offer keyword search. No automatic retries, provider switching or model downloads. Server mode and browser mode must match.

Cloudflare receives the question, instructions, subject and any selected context. Three passages at most are sent from a chosen document. Recent chat is optional and off when reopening saved conversations. The account email, profile photo, original file and login credentials are excluded. Typed text and selected excerpts may themselves contain personal data. Review [Cloudflare data handling](https://developers.cloudflare.com/workers-ai/platform/data-usage/), [service terms](https://www.cloudflare.com/service-specific-terms-developer-platform/), [AI usage policy](https://www.cloudflare.com/service-specific-terms-other-terms/) and the [model policy](https://huggingface.co/openai/gpt-oss-20b/blob/main/USAGE_POLICY). Before a broad rollout to minors, review age assurance, required notices, guardian consent, abuse reporting and safety evaluation in each launch region. Start with [US FTC guidance](https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions) and [EU guidance](https://commission.europa.eu/law/law-topic/data-protection/information-business-and-organisations/legal-grounds-processing-data/are-there-any-specific-safeguards-data-about-children_en). Use the tutor for practice only.

## Operator steps

1. Sign in to the [Cloudflare dashboard](https://dash.cloudflare.com/) and confirm Workers Free. No domain transfer is necessary. Under Workers AI choose **Use REST API** and **Create a Workers AI API Token**. Limit it to Workers AI Read and Edit for this account. Copy the account ID and token as described in [Cloudflare's setup guide](https://developers.cloudflare.com/workers-ai/get-started/rest-api/).
2. Set `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` in the ignored `apps/api/.env` for local live tests. Keep the token out of chat, command history, browser builds and Git. On the Vercel project add these as Production variables, with the token marked Sensitive. Do not put the token in a VITE variable. Confirm the plan before any live call.
3. In the NEXUS Supabase project with migrations 001–006, run [007_hosted_tutor.sql](../supabase/migrations/007_hosted_tutor.sql) once. It adds a private reservation table and authenticated function. Existing profile and study rows are untouched. Without this function the API refuses to call the model.
4. Set `NEXUS_AI_MODE=cloudflare` for the server and `VITE_AI_MODE=cloudflare` for the browser build. Keep the current production domain on the tested version while evaluating a staged deployment.
5. Run the tests below, review the generated answers, complete a signed-in staging check with a dedicated test user, and verify privacy and access controls before promotion. Verify the public release afterwards. To roll back, promote the previous device deployment or rebuild with both modes set to `device`. No data rollback is required.

## Tests

Run from the project root. These first checks use local or simulated services.

```sh
VITE_AI_MODE=cloudflare npm run build
npm test
bash tests/restore-and-capacity.sh
bash tests/restore-and-capacity.sh tutor
NEXUS_CHECK_AI_MODE=cloudflare node tests/device-release.mjs
```

The opt-in tests below consume real Cloudflare allowance. Use the three fixed quality prompts first. Review the replies before starting the 60-session test. Both commands avoid hosted Supabase. The second runs the NEXUS HTTP API with a disposable PostgreSQL database and simulated Supabase login and REST transport. All 60 sessions share a thread ID to test row isolation. Each question has a distinct expected numeric answer. The test releases the model calls together and counts outstanding HTTP calls, completed streams and correct answers visible only to their owners. It cannot measure provider-side parallelism, worldwide access, production sign-ins or sustained classroom usage. The rehearsal command above uses simulated model replies.

```sh
NEXUS_FREE_TEST=yes node --env-file=apps/api/.env --import tsx tests/live-tutor.ts quality
NEXUS_FREE_TEST=yes bash tests/restore-and-capacity.sh tutor-live
```

After promotion, run `NEXUS_CHECK_AI_MODE=cloudflare node tests/public-release.mjs` to check the deployed bundle, mode, routes and protected endpoints without signing in.
