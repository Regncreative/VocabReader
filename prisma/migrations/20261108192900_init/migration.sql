-- CreateTable
CREATE TABLE "PDFDocument" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "filename" TEXT NOT NULL,
    "filePath" TEXT NOT NULL,
    "fileHash" TEXT NOT NULL,
    "fileSize" INTEGER NOT NULL,
    "totalPages" INTEGER NOT NULL,
    "lastReadPage" INTEGER NOT NULL DEFAULT 1,
    "lastOpenedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Vocabulary" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "word" TEXT NOT NULL,
    "normalizedWord" TEXT NOT NULL,
    "meaning" TEXT,
    "definition" TEXT,
    "partOfSpeech" TEXT,
    "exampleSentence" TEXT,
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "WordOccurrence" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "vocabularyId" TEXT NOT NULL,
    "pdfDocumentId" TEXT NOT NULL,
    "pageNumber" INTEGER NOT NULL,
    "contextSentence" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WordOccurrence_vocabularyId_fkey" FOREIGN KEY ("vocabularyId") REFERENCES "Vocabulary" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "WordOccurrence_pdfDocumentId_fkey" FOREIGN KEY ("pdfDocumentId") REFERENCES "PDFDocument" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "LearningProgress" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "vocabularyId" TEXT NOT NULL,
    "easeFactor" REAL NOT NULL DEFAULT 2.5,
    "interval" INTEGER NOT NULL DEFAULT 0,
    "repetitions" INTEGER NOT NULL DEFAULT 0,
    "nextReviewAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastReviewedAt" DATETIME,
    CONSTRAINT "LearningProgress_vocabularyId_fkey" FOREIGN KEY ("vocabularyId") REFERENCES "Vocabulary" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "PDFDocument_filePath_key" ON "PDFDocument"("filePath");

-- CreateIndex
CREATE UNIQUE INDEX "PDFDocument_fileHash_key" ON "PDFDocument"("fileHash");

-- CreateIndex
CREATE INDEX "PDFDocument_lastOpenedAt_idx" ON "PDFDocument"("lastOpenedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Vocabulary_normalizedWord_key" ON "Vocabulary"("normalizedWord");

-- CreateIndex
CREATE INDEX "Vocabulary_status_idx" ON "Vocabulary"("status");

-- CreateIndex
CREATE INDEX "Vocabulary_createdAt_idx" ON "Vocabulary"("createdAt");

-- CreateIndex
CREATE INDEX "WordOccurrence_pdfDocumentId_pageNumber_idx" ON "WordOccurrence"("pdfDocumentId", "pageNumber");

-- CreateIndex
CREATE UNIQUE INDEX "WordOccurrence_vocabularyId_pdfDocumentId_pageNumber_key" ON "WordOccurrence"("vocabularyId", "pdfDocumentId", "pageNumber");

-- CreateIndex
CREATE UNIQUE INDEX "LearningProgress_vocabularyId_key" ON "LearningProgress"("vocabularyId");

-- CreateIndex
CREATE INDEX "LearningProgress_nextReviewAt_idx" ON "LearningProgress"("nextReviewAt");
