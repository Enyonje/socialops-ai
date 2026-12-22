CREATE TABLE "socialops"."Invite" ("id" TEXT PRIMARY KEY, "hash" TEXT NOT NULL, "email" TEXT NOT NULL, "organizationId" TEXT, "createdById" TEXT NOT NULL, "expiresAt" TIMESTAMP(3) NOT NULL, "usedAt" TIMESTAMP(3));
CREATE UNIQUE INDEX "Invite_hash_key" ON "socialops"."Invite"("hash");
