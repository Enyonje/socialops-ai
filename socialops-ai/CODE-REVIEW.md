# SocialOps AI — code review and patch notes

## Changes made

- Restored the complete public marketing-site styling in `apps/web/src/style.css`. The uploaded stylesheet had no `.public-*` rules, so the landing, features, pricing, guides, contact, navigation, and footer sections were inheriting dashboard styles without their intended layout.
- Scoped the dashboard footer rules to `.main footer` so they no longer override the public-site footer.
- Added responsive layouts for tablet and mobile, keyboard focus styles, reduced-motion support, and proper form-field styling for the public contact page.
- Fixed adapter readiness so an integration's configuration is evaluated dynamically rather than frozen when the API module is first imported.
- Updated the LinkedIn adapter to use the dynamic readiness contract and made `/api/v1/providers` report current configuration status.
- Expanded the API build script to syntax-check the LinkedIn integration and publishing adapter/worker files too.
- Fixed the frontend route check so `/apple` is not accidentally treated as the `/app` workspace route.
- Added a root npm workspace manifest so the API and web app can be installed and built from the repository root.

## Files reviewed

### Web

- `apps/web/src/App.jsx` — public routes, workspace route selection, page metadata, contact form behavior, and workspace UI wiring.
- `apps/web/src/main.jsx` — React entry point and stylesheet import.
- `apps/web/src/style.css` — dashboard styles and restored public-site styles.
- `apps/web/index.html` — viewport, base metadata, and app mount point.
- `apps/web/package.json` — Vite/React scripts and dependencies.
- `apps/web/vite.config.js` — development API proxy and environment-file location.
- `apps/web/vercel.json` — SPA fallback routing.

### API

- `apps/api/src/app.js` — Fastify setup, CORS, Helmet, rate limiting, and error handling.
- `apps/api/src/config.js` — port, allowed origins, and publishing poll interval.
- `apps/api/src/db.js` — Prisma client initialization.
- `apps/api/src/routes.js` — workspace, content, approval, scheduling, AI agent, inbox, analytics, competitor, automation, and provider routes.
- `apps/api/src/server.js` — server startup, worker loop, and graceful shutdown.
- `apps/api/src/providers.js` — supported social platform catalogue.
- `apps/api/src/token-vault.js` — AES-256-GCM token encryption/decryption.
- `apps/api/src/integrations/linkedin.js` — LinkedIn OAuth callback, state handling, token storage, and text publishing.
- `apps/api/src/publishing/adapters.js` — adapter registry and readiness handling.
- `apps/api/src/publishing/worker.js` — scheduled publication claim, delivery, retry, and status handling.
- `apps/api/package.json` — API scripts and dependencies.
- `apps/api/prisma/schema.prisma` and all three migration SQL files — SocialOps schema, publication delivery fields, and LinkedIn OAuth state.

## Validation performed

- All API JavaScript source files passed `node --check` through the expanded API build script.
- `App.jsx` passed TypeScript's JSX syntax parser.
- `style.css` parsed successfully with PostCSS (269 top-level nodes).
- Dynamic publishing-adapter readiness behavior passed a focused runtime test.

## Remaining release blockers (not silently represented as complete)

1. The uploaded archive does not include installed web dependencies. `npm run build` for the web app could not run here because Vite is not installed in the archive. Install from the new root workspace manifest, then run `npm install` and `npm run build`.
2. Only LinkedIn has a real OAuth/publishing adapter in this snapshot. Instagram, Facebook, TikTok, YouTube, X, Pinterest, and Threads are catalogue entries, not completed integrations.
3. The public contact form currently changes to a local success state; it does not send or persist an inquiry. It needs a real delivery endpoint/provider before being advertised as operational.
4. Campaign and team data are stored in browser localStorage; they are not shared workspace records yet. Social listening, inbox entries, and analytics are not yet live platform sync in this snapshot.
5. Workspace APIs currently have no user authentication or workspace-membership authorization. This matches the agreed build order (authentication last), but production data must not be treated as protected until that phase is implemented and tested.
6. The LinkedIn connect route is intentionally blocked in production until workspace authorization exists. This is safer than exposing OAuth account linking without an authenticated owner.
7. A live database migration/deployment, browser-level responsive check, OAuth round-trip, and actual social publishing test were not run from this archive.

## Run after applying

From the repository root:

```bash
npm install
npm run build
```

For local development, run the API and web app in separate terminals:

```bash
npm run dev:api
npm run dev:web
```

Set the API environment variables in the API environment file, including `DATABASE_URL`, `WEB_ORIGIN`, and the provider keys you actually configure. Do not commit secrets.


## Agentic operations release (2026-12-06)

- Added persisted Agent Action usage ledger and monthly tier quotas (Free/Growth/Agency/Scale).
- Added source-to-multi-platform repurposing endpoint and workspace UI.
- Added brand governance review, inbox intent triage, calendar optimization and trend/crisis analysis endpoints.
- Added single-use, seven-day external client approval links and public review page.
- Added Stripe Scale plan support and organization metadata at checkout.
- Updated SEO metadata, sitemap/robots rules and private-route noindex headers.
- Added API environment template and deployment/runbook documentation.

Validation: API JavaScript syntax checks passed; App.jsx JSX transpilation parse passed. Full npm install/build and Prisma schema validation could not be completed in this environment because dependency installation timed out. Database migration, Stripe webhook, live AI provider, OAuth, and production workflow tests remain required.
