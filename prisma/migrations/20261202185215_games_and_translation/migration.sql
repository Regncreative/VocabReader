-- CreateTable
CREATE TABLE "TranslationCache" (
    "normalizedWord" TEXT NOT NULL PRIMARY KEY,
    "translation" TEXT NOT NULL,
    "alternatives" TEXT NOT NULL,
    "partOfSpeech" TEXT,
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
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_Vocabulary" ("createdAt", "definition", "exampleSentence", "id", "meaning", "normalizedWord", "partOfSpeech", "status", "updatedAt", "word") SELECT "createdAt", "definition", "exampleSentence", "id", "meaning", "normalizedWord", "partOfSpeech", "status", "updatedAt", "word" FROM "Vocabulary";
DROP TABLE "Vocabulary";
ALTER TABLE "new_Vocabulary" RENAME TO "Vocabulary";
CREATE UNIQUE INDEX "Vocabulary_normalizedWord_key" ON "Vocabulary"("normalizedWord");
CREATE INDEX "Vocabulary_status_idx" ON "Vocabulary"("status");
CREATE INDEX "Vocabulary_createdAt_idx" ON "Vocabulary"("createdAt");
CREATE INDEX "Vocabulary_isForgettable_idx" ON "Vocabulary"("isForgettable");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
