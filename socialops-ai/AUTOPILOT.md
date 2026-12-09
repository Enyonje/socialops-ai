# SocialOps Autopilot (autonomous content + visual engine)

Loop: **trigger → plan → write (structured JSON) → render visual → stage in approval queue**.

- `src/autopilot/engine.js` – finds empty calendar slots (per platform, `postsPerDay` over `horizonDays` at `postHourUtc`), rotates content pillars (least-used first), pulls RSS signals, makes one structured LLM call per slot (copy, hashtags, CTA, `visual_type`, `image_prompt`, `overlay_text`, risk flags), renders the visual, and creates a `ContentItem` + `Approval`.
- Track A (`templates.js`): server-side branded SVG quote/stat/carousel cards from the workspace brand kit. No external service. Stored in `visualSvg` (carousel slides in `overlay.slideSvgs`).
- Track B (`imagegen.js`): OpenAI Images or fal.ai Flux, uploaded to Supabase Storage, URL saved in `imageUrl`. If the provider/storage is missing or the budget is exhausted it falls back to a template card and records why in `overlay.visualNote`.
- Guardrails: monthly budget in cents per workspace (`AgentActionUsage.costCents`), existing monthly action quota, per-workspace run lock plus DB claim for multi-instance safety, RSS fetch SSRF guard, news text passed to the model as untrusted data.
- Auto-approve only happens when ALL are true: workspace `autoApprove` on, the pillar has `evergreen` and `autoApprove` set, the model's risk flags are clear, and a keyword screen (promotions, claims, finance/health, news/crisis words) passes. Otherwise the post goes to the queue as `IN_REVIEW`. Auto-approved posts are only scheduled if a non-development account for that platform exists.

## API
- `GET  /api/v1/workspaces/:wid/autopilot` – settings, month spend, capabilities
- `PUT  /api/v1/workspaces/:wid/autopilot` – update settings (pillars, feeds, brandKit, budget, toggles)
- `POST /api/v1/workspaces/:wid/autopilot/run` – run now; `{ "dryRun": true }` lists the slots it would fill without spending anything

The worker ticks every `AUTOPILOT_TICK_MS` (default 15 min) and runs each enabled workspace every `runEveryHours`.

## Environment
`SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `SUPABASE_BUCKET` (public bucket, default `socialops-media`), `IMAGE_PROVIDER` (`openai`|`fal`), `OPENAI_IMAGE_MODEL`, `FAL_KEY`, `FAL_MODEL`, `IMAGE_COST_CENTS` (default 4), `AUTOPILOT_COPY_COST_CENTS` (default 1), `AUTOPILOT_TICK_MS`.

Deploy: `npm run db:generate && npm run db:deploy` (migration `20261209100000_autopilot_engine`).

## Not done / caveats
- No web UI yet for autopilot settings; use the API.
- Copy cost is a flat estimate, not measured tokens (the provider helpers don't return usage).
- Image API calls and Supabase upload are untested against live services.
- The existing workspace API still has no authentication; anyone with a workspace ID can toggle autopilot or auto-approve. Fix before real customers.
