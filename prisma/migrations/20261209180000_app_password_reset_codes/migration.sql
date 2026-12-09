-- CreateTable
CREATE TABLE "app_password_reset_codes" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "app_password_reset_codes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "app_password_reset_codes_email_idx" ON "app_password_reset_codes"("email");

-- CreateIndex
CREATE INDEX "app_password_reset_codes_expiresAt_idx" ON "app_password_reset_codes"("expiresAt");
