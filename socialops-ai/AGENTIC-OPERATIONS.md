# SocialOps Agentic Operations

## Implemented in this release

- **Autonomous Repurposing Engine**: accepts an article, transcript, brief or pasted source text and creates channel-specific drafts for selected platforms. URL input is a source label only; paste extracted page text because this release does not crawl arbitrary URLs.
- **Brand Brain grounding**: existing workspace brand voice, audience and guidelines are passed into agent prompts.
- **Brand Governance Agent**: reviews an existing draft for tone, unsupported claims, prohibited language and common safety concerns. It returns recommendations and does not silently rewrite or publish.
- **Revenue & Inbox Triage Agent**: classifies an inbox item, estimates intent and drafts a suggested reply. It never sends the reply.
- **Self-Optimizing Calendar Agent**: analyzes available analytics snapshots and scheduled content, then returns experiments and queue risks. It does not automatically reschedule or change content.
- **Trend & Crisis Agent**: analyzes supplied signals plus upcoming queue context. Signals are manually supplied in this release; there is no always-on platform listening connector.
- **Client approval links**: secure random, single-use, seven-day approval URLs without client login.
- **Agent Action metering**: monthly usage ledger and quota checks. Free: 10; Growth: 500; Agency: 2,500; Scale: 10,000 monthly action units per workspace.

## Required deployment steps

1. Configure `DATABASE_URL`, `WEB_ORIGIN`, `APP_URL`, and at least one LLM provider key.
2. Configure Stripe secret/webhook keys and recurring Price IDs for Growth, Agency and Scale. The Stripe webhook endpoint is `/api/v1/billing/webhook`.
3. Run `npm install` from the repository root.
4. Run `npm run db:generate` and `npm run db:deploy` from the repository root before deploying the API.
5. Deploy API and web app. Set `VITE_API_URL` if the API is not served through the same origin.
6. Confirm social provider OAuth and publishing scopes before enabling any live posting.

## Important boundaries

This repository still does not contain completed official API/OAuth adapters for Instagram, Facebook, TikTok, YouTube, X, Pinterest or Threads. LinkedIn support remains the only real platform integration in this codebase. A public handle is not an authorized connection. The calendar worker must not report success without a configured adapter.

Inbox entries are currently database records. Live DM/comment ingestion requires official webhooks and app review for each network. CRM handoff, revenue attribution and automated outbound replies require a connected CRM/commerce source and explicit business rules; this release provides triage and reply suggestions only.

The app's existing workspace API is still not protected by full user authentication and membership authorization. Quota checks and random client-review tokens are not substitutes for authentication. Keep production workspace IDs private and complete the authentication/authorization phase before onboarding real customer data.

## SEO changes

- Refined product metadata around autonomous social media operations and agentic workflows.
- Added noindex rules for `/app` and `/review/*`, plus Vercel `X-Robots-Tag` headers.
- Kept public marketing routes in the sitemap and excluded private workflows.
- Expanded pricing presentation around action-based plans.

SEO limitation: the marketing site remains a Vite SPA. For strongest organic performance, build server-rendered or prerendered landing pages for high-intent terms (social media automation for agencies, AI social media workflow, cross-platform content repurposing, social inbox automation) and publish original comparison/use-case pages. Metadata alone does not guarantee indexing or rankings.
