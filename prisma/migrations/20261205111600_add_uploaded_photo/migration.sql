-- CreateTable
CREATE TABLE "uploaded_photo" (
    "id" TEXT NOT NULL,
    "blobName" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "uploadedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "uploaded_photo_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "uploaded_photo_blobName_key" ON "uploaded_photo"("blobName");

-- CreateIndex
CREATE INDEX "uploaded_photo_uploadedById_idx" ON "uploaded_photo"("uploadedById");
