# Contributing to NEXUS AI

Start with the [local setup](../docs/README.md#run-locally). The homepage quiz works with no credentials. For sign-in, uploads and saved work, use a development Supabase project and disposable learner accounts.

## Report a problem

Include the page, browser, steps to reproduce, expected result and actual result. For tutor issues, mention whether you used keyword search, an on-device model or the hosted tutor. The [sample files](../tests/data) are useful for reproducing upload problems.

Issues and pull requests are public. Keep real student documents, email addresses, verification codes, tokens and environment files out of reports. If you see another account’s data, stop and report the problem privately to [NEXUS support](mailto:nexus-ai-study-support@googlegroups.com) without including that data.

## Submit a change

1. Create a branch from `main` and keep the change focused on one problem.
2. Add a regression test near the code you changed. Use [Playwright](../tests/e2e) for interactions that cross pages or switch accounts.
3. Run `npm run build` and `npm test`. For browser changes, install Chromium with `npx playwright install chromium` and run `npm run e2e`.
4. In the pull request, describe what changed for the learner and which checks you ran. Use sample data for screenshots.

See the [testing guide](../tests/README.md) for database and model checks. Live checks use external services and require a separate test environment.
