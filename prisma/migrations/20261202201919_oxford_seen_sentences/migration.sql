-- CreateTable
CREATE TABLE "PageView" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "pdfDocumentId" TEXT NOT NULL,
    "pageNumber" INTEGER NOT NULL,
    "day" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PageView_pdfDocumentId_fkey" FOREIGN KEY ("pdfDocumentId") REFERENCES "PDFDocument" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "SentenceTranslation" (
    "sentence" TEXT NOT NULL PRIMARY KEY,
    "translation" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "fetchedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Vocabulary" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "word" TEXT NOT NULL,
    "normalizedWord" TEXT NOT NULL,
    "meaning" TEXT,
    "definition" TEXT,
    "partOfSpeech" TEXT,
    "exampleSentence" TEXT,
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "isForgettable" BOOLEAN NOT NULL DEFAULT false,
    "forgottenCount" INTEGER NOT NULL DEFAULT 0,
    "lastForgottenAt" DATETIME,
    "cefr" TEXT,
    "origin" TEXT NOT NULL DEFAULT 'pdf',
    "seenCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_Vocabulary" ("createdAt", "definition", "exampleSentence", "forgottenCount", "id", "isForgettable", "lastForgottenAt", "meaning", "normalizedWord", "partOfSpeech", "status", "updatedAt", "word") SELECT "createdAt", "definition", "exampleSentence", "forgottenCount", "id", "isForgettable", "lastForgottenAt", "meaning", "normalizedWord", "partOfSpeech", "status", "updatedAt", "word" FROM "Vocabulary";
DROP TABLE "Vocabulary";
ALTER TABLE "new_Vocabulary" RENAME TO "Vocabulary";
CREATE UNIQUE INDEX "Vocabulary_normalizedWord_key" ON "Vocabulary"("normalizedWord");
CREATE INDEX "Vocabulary_status_idx" ON "Vocabulary"("status");
CREATE INDEX "Vocabulary_createdAt_idx" ON "Vocabulary"("createdAt");
CREATE INDEX "Vocabulary_isForgettable_idx" ON "Vocabulary"("isForgettable");
CREATE INDEX "Vocabulary_cefr_idx" ON "Vocabulary"("cefr");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "PageView_pdfDocumentId_pageNumber_day_key" ON "PageView"("pdfDocumentId", "pageNumber", "day");
