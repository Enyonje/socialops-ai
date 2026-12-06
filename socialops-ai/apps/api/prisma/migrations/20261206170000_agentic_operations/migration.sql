ALTER TABLE socialops."Approval" ADD COLUMN IF NOT EXISTS "publicToken" TEXT;
ALTER TABLE socialops."Approval" ADD COLUMN IF NOT EXISTS "expiresAt" TIMESTAMP(3);
CREATE UNIQUE INDEX IF NOT EXISTS "Approval_publicToken_key" ON socialops."Approval"("publicToken");
CREATE TABLE IF NOT EXISTS socialops."AgentActionUsage" (
  "id" TEXT NOT NULL,
  "workspaceId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "units" INTEGER NOT NULL DEFAULT 1,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AgentActionUsage_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AgentActionUsage_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES socialops."Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "AgentActionUsage_workspaceId_createdAt_idx" ON socialops."AgentActionUsage"("workspaceId", "createdAt");
CREATE INDEX IF NOT EXISTS "AgentActionUsage_action_createdAt_idx" ON socialops."AgentActionUsage"("action", "createdAt");
