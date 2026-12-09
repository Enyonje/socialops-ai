ALTER TABLE socialops."ContentItem" ADD COLUMN IF NOT EXISTS "visualType" TEXT;
ALTER TABLE socialops."ContentItem" ADD COLUMN IF NOT EXISTS "imagePrompt" TEXT;
ALTER TABLE socialops."ContentItem" ADD COLUMN IF NOT EXISTS "imageUrl" TEXT;
ALTER TABLE socialops."ContentItem" ADD COLUMN IF NOT EXISTS "overlay" JSONB;
ALTER TABLE socialops."ContentItem" ADD COLUMN IF NOT EXISTS "origin" TEXT NOT NULL DEFAULT 'manual';
ALTER TABLE socialops."ContentItem" ADD COLUMN IF NOT EXISTS "pillar" TEXT;
ALTER TABLE socialops."AgentActionUsage" ADD COLUMN IF NOT EXISTS "costCents" INTEGER NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS socialops."AutopilotSettings" (
  "id" TEXT NOT NULL,
  "workspaceId" TEXT NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT false,
  "postsPerDay" INTEGER NOT NULL DEFAULT 1,
  "horizonDays" INTEGER NOT NULL DEFAULT 7,
  "maxPostsPerRun" INTEGER NOT NULL DEFAULT 5,
  "runEveryHours" INTEGER NOT NULL DEFAULT 24,
  "postHourUtc" INTEGER NOT NULL DEFAULT 9,
  "pillars" JSONB NOT NULL DEFAULT '[]',
  "feeds" JSONB NOT NULL DEFAULT '[]',
  "brandKit" JSONB NOT NULL DEFAULT '{}',
  "visualMode" TEXT NOT NULL DEFAULT 'template',
  "autoApprove" BOOLEAN NOT NULL DEFAULT false,
  "monthlyBudgetCents" INTEGER NOT NULL DEFAULT 500,
  "lastRunAt" TIMESTAMP(3),
  "lastRunSummary" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AutopilotSettings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AutopilotSettings_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES socialops."Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "AutopilotSettings_workspaceId_key" ON socialops."AutopilotSettings"("workspaceId");
