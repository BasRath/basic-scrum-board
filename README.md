# Basic Scrum Board

A collaborative, single-page Next.js scrum board with a kawaii doomsday-prepper
mascot. Create tickets, edit descriptions, move work through **To Do**, **In
Progress**, and **Done**, and delete finished work. Your successful changes appear
immediately; other collaborators' changes are fetched every 30 seconds.

Creating a ticket requires a non-blank title and description. Drag a ticket onto
another lane to change its status, or open it and click **Edit ticket** to change
its title, description, and status. Edits are saved only with **Save changes**;
**Cancel** discards the draft. Use the **···** button on a column to sort it
newest first (default), oldest first, or by title A–Z / Z–A; each column keeps
its own order for the current session.

## Run locally

Requires Node.js 20.19+, 22.13+, or 24+ and npm.

```sh
npm ci
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000. The example environment file uses local SQLite at
`local.db` in the project directory; no Turso account or auth token is needed.
The database file is git-ignored. To use hosted Turso for local development,
replace `TURSO_DATABASE_URL` with the database URL and set `TURSO_AUTH_TOKEN` in
`.env.local`. Keep the token server-side and never commit it. Without a database
URL, the UI still loads, but API requests return a helpful 503 error rather than
silently storing data in memory.

### Turso and deployment

1. Import this repository into Vercel as a Next.js project.
2. Create a Turso database and set `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`
   in the Vercel project's environment variables. Use a separate database for
   preview/development if those environments should not share production tickets.
3. Deploy. Vercel runs `npm run build`; use a hosted Turso database for deployment
   rather than a local SQLite file, since the deployment filesystem is not durable.

The server stores tickets in a Turso/libSQL `tickets` table and the next ticket ID
in a `meta` table. Tables are initialized automatically. Write transactions
serialize concurrent changes; IDs start at 1 and are never reused after deletion.
Stale ticket edits return 409 rather than overwriting someone else's work. The
board supports up to 5,000 active tickets and is not intended as a high-throughput
issue tracker.

## API

Click **api-spec** in the page footer for the interactive documentation popup.
Responses and errors use JSON (except successful deletion); responses are not
cached.

| Method | Endpoint | Result |
| --- | --- | --- |
| GET | `/api/tickets` | `{ "tickets": [...] }` |
| POST | `/api/tickets` | Create `{ "title": "...", "description": "..." }`; returns 201 `{ "ticket": ... }` |
| GET | `/api/tickets/1` | Returns `{ "ticket": ... }` or 404 |
| PATCH | `/api/tickets/1` | Update title, description and/or status; include the current `updatedAt`; returns `{ "ticket": ... }` |
| DELETE | `/api/tickets/1` | Returns 204, or 404 if absent |

POST/PATCH require `Content-Type: application/json`. Titles are trimmed and must
contain 1–160 characters; descriptions are required on creation, cannot be blank
when supplied in an update, and are limited to 10,000 characters.
Status is `todo`, `in-progress`, or `done`. Each ticket has
`id`, `title`, `description`, `status`, `createdAt`, and `updatedAt` (UTC ISO dates).
Unknown fields are rejected; request bodies are limited to 64 KiB.

```sh
curl -X POST http://localhost:3000/api/tickets \
  -H 'Content-Type: application/json' \
  -d '{"title":"Pack the emergency kit","description":"Snacks first."}'
```

Errors have the shape `{ "error": "message" }`: 400 invalid input, 403 cross-origin
write, 404 missing ticket, 409 stale edit/contention/capacity, 413 oversized body,
415 unsupported media type, and 503 unavailable storage.

## Security and accessibility

This is an intentionally **shared, unauthenticated board**: anyone who can access
the deployment can read, create, edit, and delete tickets through the page or API.
Do not store secrets or personal data. Use Vercel Deployment Protection (including
API routes) or add authentication and durable rate limiting before exposing
sensitive work or a publicly advertised deployment. Origin checks prevent
cross-site browser writes, not direct API clients or abuse.

Turso credentials stay on the server. User content is rendered as text, not HTML.
Inputs are validated server-side and storage failures do not disclose credentials.
Dialogs use native modal focus trapping and Escape handling; forms have labels and
keyboard-accessible controls.

## Checks and tests

```sh
npm run lint
npm test
npx playwright install chromium # one-time browser setup
npm run test:e2e
npm run build
npm start
```

`npm test` runs unit tests for input validation and ticket IDs, plus integration
tests for the API routes against an isolated local SQLite database. `npm run
test:e2e` runs browser scenarios from the Gherkin feature files using
Playwright-BDD. It starts a local app with a dedicated database under
`.test-data/`; it does not use the database settings in `.env.local`.

The Gherkin scenarios live in `tests/e2e/features/`, with their browser steps in
`tests/e2e/steps/`. Generated tests, browser reports, and test databases are
git-ignored.

The Zod override in `package.json` patches an advisory in a transitive dependency;
retain it until that dependency updates its pinned version.
