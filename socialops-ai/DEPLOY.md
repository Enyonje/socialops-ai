# Deploy
1. Back up the database.
2. Set the variables in `apps/api/.env.example`. The web build needs `VITE_API_URL=https://<api-host>/api/v1` unless same-origin.
3. `npm install`, then `npm run db:deploy -w @socialops/api`.
4. Deploy API and web together (the old web app cannot sign in).
5. Smoke test: sign up, create a draft, approve, schedule, check it publishes.

Existing workspaces have no owner. After signing up, link yours:
`UPDATE "socialops"."User" SET "organizationId"='<old id>' WHERE email='<you>';` then sign out (clear site data) and sign in.
