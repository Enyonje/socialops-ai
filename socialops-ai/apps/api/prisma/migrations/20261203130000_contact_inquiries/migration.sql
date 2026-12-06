CREATE TABLE IF NOT EXISTS "socialops"."ContactInquiry" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "teamSize" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "source" TEXT NOT NULL DEFAULT 'website',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ContactInquiry_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "ContactInquiry_createdAt_idx" ON "socialops"."ContactInquiry"("createdAt");
CREATE INDEX IF NOT EXISTS "ContactInquiry_email_idx" ON "socialops"."ContactInquiry"("email");
