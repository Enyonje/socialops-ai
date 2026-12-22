# Governed agents (MCP)
Deploy: `npm install`, `prisma migrate deploy`, set `GOVERNANCE_ADMIN_TOKEN`.
1. `POST /api/v1/governance/:wid/keys {"name":"claude"}` (admin Bearer token) returns a key once.
2. Point an MCP client at `https://<api-host>/mcp` with `Authorization: Bearer <key>`.
3. `PUT /api/v1/governance/:wid {"mode":"SUPERVISED"}`. Default is SHADOW. AUTONOMOUS needs 20+ decisions, 90% approved.

Limits apply to MCP agent actions only, not the existing autopilot or REST routes.
X prices default to $0.015 / $0.200 per link post (`X_POST_MILLS`, `X_LINK_POST_MILLS`); verify against X.
