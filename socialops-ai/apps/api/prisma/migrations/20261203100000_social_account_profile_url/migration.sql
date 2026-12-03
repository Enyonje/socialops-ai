-- The Prisma model exposes profileUrl, but the original SocialAccount table
-- did not include the column. Production account reads therefore failed with
-- a missing-column error (P2022 / PostgreSQL 42703).
ALTER TABLE "socialops"."SocialAccount"
ADD COLUMN IF NOT EXISTS "profileUrl" TEXT;
