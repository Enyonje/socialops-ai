CREATE TABLE IF NOT EXISTS "socialops"."BillingSubscription" (
  "id" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "organizationId" TEXT,
  "plan" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "stripeCustomerId" TEXT NOT NULL,
  "stripeSubscriptionId" TEXT NOT NULL,
  "currentPeriodEnd" TIMESTAMP(3),
  "cancelAtPeriodEnd" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "BillingSubscription_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "BillingSubscription_stripeCustomerId_key" ON "socialops"."BillingSubscription"("stripeCustomerId");
CREATE UNIQUE INDEX IF NOT EXISTS "BillingSubscription_stripeSubscriptionId_key" ON "socialops"."BillingSubscription"("stripeSubscriptionId");
CREATE INDEX IF NOT EXISTS "BillingSubscription_email_idx" ON "socialops"."BillingSubscription"("email");
