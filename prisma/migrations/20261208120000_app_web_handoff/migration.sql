-- CreateTable
CREATE TABLE "app_web_handoffs" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "audience" "AppAudience" NOT NULL,
    "subjectId" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "app_web_handoffs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "app_web_handoffs_tokenHash_key" ON "app_web_handoffs"("tokenHash");

-- CreateIndex
CREATE INDEX "app_web_handoffs_expiresAt_idx" ON "app_web_handoffs"("expiresAt");

