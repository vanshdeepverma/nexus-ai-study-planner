# On-device AI release

## Configuration

Use default device mode on the frontend and API. The mixed-age site must keep Gemini disabled, even if a credential from an earlier release remains configured. The old integration is opt-in for separate eligible deployments via both VITE_AI_MODE and NEXUS_AI_MODE. The public site's privacy notice assumes device mode. Google sign-in is independent. Verify that GET /api/health returns X-Nexus-AI set to device and that no model API requests leave the browser. Roll forward with a device-only fix if a problem occurs. A rollback to the previous site would reactivate Gemini.

Supabase authentication, original files, chat history, user preferences, exam results and other saved work remain online and account-scoped. No destructive migration or change to the data access policies is required. Existing text excerpts can be read without reindexing. Each new text section has a normalized feature-hashed vector to support the existing database schema. Keyword search uses BM25 on the learner's own excerpts. Device mode uses no hosted embeddings.

## Learner experience

1. Open AI Tutor and choose On-device AI. Select Download & start on a sufficiently capable device, preferably on Wi-Fi. The [Qwen 2.5 0.5B Instruct model](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF) is approximately 491 MB. The [Wllama runtime](https://github.com/ngxson/wllama) uses a separate worker and WebAssembly. Only public model bytes are cached. Browser storage quotas and private browsing can prevent caching.
2. For slow or restricted connections, transfer the exact file using a trusted channel and select Use a model file instead. Both paths verify SHA-256 against the pinned release in apps/web/src/deviceAssets.ts. Reuse the saved model or remove it from the same panel. Browser site data removal also clears the model.
3. Search my notes retrieves matching passages without any model. Objective document assessments and document-based practice papers without coding also work without a model. New objective questions use exact-word recall with the source sentence in the explanation. Topic-only quizzes generate the source note on the device first. Image text recognition uses self-hosted Tesseract English resources. Cross-language accuracy varies. Selectable text files are preferable for non-English sources.
4. On-device generation is slower on low-power devices. Long inputs can exceed the 4,096-token window. Tutor responses use up to two matching passages. Written exam questions use batches of source text. Objective exercises identify exact missing words in the original or generated note and include the source sentence in feedback. Study kits sample up to eight sections. Split large materials by chapter for more complete coverage. Always review model-generated advice, citations, answer keys and practice marks.

## Reproducible checks

Use npm run build, npm test, npm run e2e and bash tests/restore-and-capacity.sh. The local Playwright fixture retains intercepted legacy cloud workflows for regression coverage. Set NEXUS_TEST_GGUF to the verified local model file for real inference. Run node tests/device-release.mjs with the same variable to exercise the production-mode app with isolated test accounts, or set NEXUS_TEST_DOWNLOAD=1 to test the public download. No production account or real learner content is needed. Run node tests/public-release.mjs and node tests/public-browser.mjs after promotion.

## Outstanding launch checks

Test the live experience on a representative mix of low-memory phones and desktops in target regions. A single local database and mock-network load run cannot establish real worldwide throughput. Monitor Vercel bandwidth and Supabase authentication, storage, egress and mail usage. First downloads may be unavailable or rate-limited in some regions. Review age-appropriate privacy, parental consent where required, moderation and safety, and independent backup and recovery before inviting children. No age verification, parental consent service or model safety certification is supplied by switching inference to a browser.
