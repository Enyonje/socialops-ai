CREATE TABLE "socialops"."Governance" ("workspaceId" TEXT PRIMARY KEY, "mode" TEXT NOT NULL DEFAULT 'SHADOW', "maxPostsPerDay" INTEGER NOT NULL DEFAULT 3, "xBudgetMills" INTEGER NOT NULL DEFAULT 5000, "blockedTerms" TEXT[] DEFAULT ARRAY[]::TEXT[], "updatedAt" TIMESTAMP(3) NOT NULL);
CREATE TABLE "socialops"."AgentKey" ("id" TEXT PRIMARY KEY, "workspaceId" TEXT NOT NULL, "name" TEXT NOT NULL, "hash" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "revokedAt" TIMESTAMP(3));
CREATE UNIQUE INDEX "AgentKey_hash_key" ON "socialops"."AgentKey"("hash");
CREATE TABLE "socialops"."AuditLog" ("id" TEXT PRIMARY KEY, "workspaceId" TEXT NOT NULL, "actor" TEXT NOT NULL, "tool" TEXT NOT NULL, "mode" TEXT NOT NULL, "outcome" TEXT NOT NULL, "detail" JSONB NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX "AuditLog_workspaceId_createdAt_idx" ON "socialops"."AuditLog"("workspaceId", "createdAt");
