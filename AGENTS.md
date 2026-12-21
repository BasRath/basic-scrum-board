<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Regression tests after every change

After every code, dependency, configuration, or test change made in response to a prompt, run the regression suite before reporting the work as done:

```sh
npm run lint
npm test
npm run test:e2e
```

- Use Node 20.19+, 22.13+, or 24+ (for example `nvm use 22`).
- If a check fails, fix the cause (or the test, if the behavior change is intentional) and rerun until all pass. Never report success with failing checks.
- Documentation-only changes need no test run.
- If Chromium is missing, run `npx playwright install chromium` once.
- Tests use isolated local SQLite databases and an isolated Next build directory. Never point tests at the production database from `.env.local`.
- When behavior changes, add or update unit/integration tests in `tests/` and Gherkin scenarios in `tests/e2e/features/` in the same change.
- Report the test results in the final summary.
