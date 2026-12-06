# SocialOps SEO audit

Audit basis: the uploaded SocialOps source archive, inspected on 6 December 2026. This is a source-code audit; live crawl, Search Console, backlink, Core Web Vitals and keyword-rank data were not available in the archive.

## Executive summary

SocialOps has a usable public marketing shell, canonical homepage metadata, Open Graph/Twitter metadata, a sitemap and robots file. The main organic-search weakness is architectural: the marketing routes are React/Vite SPA routes backed by one `index.html`. Route-specific titles/descriptions are updated client-side, but crawlers and social preview bots may initially receive the same HTML metadata for every route. Metadata changes alone do not create indexable, differentiated landing pages.

## Findings

| Priority | Finding | Impact | Recommended action |
|---|---|---|---|
| Critical | SPA-only marketing routes | Route-specific pages may be inconsistently rendered or previewed by crawlers | Add prerendering or SSR for `/`, `/features`, `/pricing`, `/guides`, `/contact` and future solution pages |
| High | Thin public route set | Limited coverage of high-intent buyer searches | Publish focused pages for agency social media automation, cross-platform content repurposing, brand governance, social inbox triage and social media approval workflows |
| High | No evidence of deep topical content cluster | Weak topical authority and internal-link opportunities | Build original, expert guides and case studies that demonstrate actual workflows and measurable outcomes |
| High | Product claims can outrun available integrations | Trust and conversion risk if live platform capabilities are implied | Label platform availability accurately; only advertise connected APIs and tested capabilities |
| Medium | Single generic software schema | Limited structured understanding of pricing, features and FAQs | Add accurate Product/SoftwareApplication, Organization, FAQ and BreadcrumbList schema to relevant prerendered pages |
| Medium | Sitemap currently covers only core marketing routes | New use-case and guide pages will not be discoverable through sitemap | Add every canonical public landing page and article; keep app/review pages excluded |
| Medium | No visible evidence of conversion measurement in source | Hard to optimize paid conversion funnel | Add consent-aware analytics events for signup, checkout start, checkout success, activation and agent-action milestones |
| Medium | No public proof assets found in source | Lower trust for a high-consideration B2B product | Publish real product screenshots, workflow demos, customer outcomes and transparent integration status |

## Implemented in this update

- Repositioned metadata around autonomous social media operations and agentic workflows.
- Updated sitemap to keep only public marketing routes.
- Added robots exclusions for `/app` and `/review/*`.
- Added Vercel `X-Robots-Tag: noindex, nofollow` headers for private workspace and review routes.
- Expanded pricing copy to explain action-based tiers.
- Added a deployment/SEO runbook in `AGENTIC-OPERATIONS.md`.

## Recommended target keyword clusters

1. **Core category:** AI social media operations, social media workflow automation, autonomous social media management.
2. **Content operations:** cross-platform content repurposing, AI social media content adaptation, social media content approval workflow.
3. **Agency operations:** social media automation for agencies, multi-client social media management, client content approval links.
4. **Engagement/revenue:** social inbox automation, social media lead qualification, buyer-intent detection from social comments.
5. **Governance:** brand voice governance for social media, social media compliance review, AI brand consistency.

These are target themes, not verified search-volume claims. Validate them with Search Console and a keyword research source before committing to a publishing calendar.

## Release checklist

- [ ] Prerender or SSR all public marketing routes.
- [ ] Validate canonical tags and rendered metadata with a crawler and social preview debugger.
- [ ] Submit the sitemap in Google Search Console and Bing Webmaster Tools.
- [ ] Verify robots and noindex behavior on `/app` and `/review/*`.
- [ ] Add conversion events and test the Stripe checkout funnel.
- [ ] Publish at least one detailed workflow page per core agent capability.
- [ ] Add real screenshots/video and integration status disclosures.
- [ ] Monitor indexed pages, impressions, clicks, branded/non-branded queries and conversion rate.

## Scope and limitations

No live website crawl, Lighthouse run, Search Console property access, backlink audit, keyword-volume lookup or production deployment test was performed. Do not interpret this source audit as proof of rankings, index coverage or Core Web Vitals performance.
