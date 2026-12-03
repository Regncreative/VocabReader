import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { cleanSelection, normalizeWord } from "@/lib/normalize";
import { MAX_SENTENCE_LENGTH } from "@/lib/text";
import {
  FIELD_LIMITS,
  isPartOfSpeech,
  isVocabularyStatus,
  type PartOfSpeech,
  type WordSummary,
} from "@/lib/vocabulary";

export type { WordSummary };

export type VocabularyErrorCode = "INVALID_WORD" | "PDF_NOT_FOUND" | "INVALID_PAGE" | "NOT_FOUND" | "INVALID_INPUT";

export class VocabularyError extends Error {
  constructor(
    public readonly code: VocabularyErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "VocabularyError";
  }
}

/** Kaydın sonucu — arayüz kullanıcıya ne olduğunu açıkça söyleyebilsin diye. */
export type SaveOutcome =
  /** Kelime ilk kez kaydedildi */
  | "created"
  /** Kelime zaten vardı; yeni sayfa/PDF karşılaşması eklendi */
  | "occurrence_added"
  /** Kelime bu PDF'in bu sayfasında zaten kayıtlı; hiçbir şey eklenmedi */
  | "already_recorded";

const summarySelect = {
  id: true,
  word: true,
  normalizedWord: true,
  meaning: true,
  definition: true,
  partOfSpeech: true,
  status: true,
  _count: { select: { occurrences: true } },
} satisfies Prisma.VocabularySelect;

type SummaryRow = Prisma.VocabularyGetPayload<{ select: typeof summarySelect }>;

function toSummary(row: SummaryRow): WordSummary {
  const { _count, ...rest } = row;
  return { ...rest, occurrenceCount: _count.occurrences };
}

function cleanSentence(sentence: string | null | undefined): string | null {
  if (typeof sentence !== "string") return null;
  const s = sentence.replace(/\s+/g, " ").trim().slice(0, MAX_SENTENCE_LENGTH + 2);
  return s.length > 0 ? s : null;
}

function isUniqueViolation(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

/**
 * PDF'te seçilen kelimeyi kaydeder. Duplicate detection'ın sunucu tarafı:
 *  - Girdi istemciye güvenilmeden sunucuda yeniden normalize edilir.
 *  - Tek transaction: kelime (normalizedWord'e göre) bulunur ya da oluşturulur, ardından
 *    (kelime, PDF, sayfa) karşılaşması yoksa eklenir.
 *  - Veritabanındaki UNIQUE kısıtları son güvencedir; eşzamanlı bir kayıt P2002'ye yol açarsa
 *    işlem bir kez daha denenir ve mevcut kayda eklenir.
 */
export async function saveWordOccurrence(
  db: PrismaClient,
  input: {
    word: string;
    pdfId: string;
    pageNumber: number;
    sentence?: string | null;
    /** Anlık çeviriden seçilen Türkçe karşılık (yalnızca yeni kelimede ya da anlamı boşsa yazılır) */
    meaning?: string | null;
    partOfSpeech?: string | null;
  },
): Promise<{ outcome: SaveOutcome; vocabulary: WordSummary }> {
  const word = cleanSelection(input.word);
  const normalizedWord = normalizeWord(input.word);
  if (!word || !normalizedWord) {
    throw new VocabularyError("INVALID_WORD", "Seçim geçerli bir kelime içermiyor.");
  }
  if (!Number.isInteger(input.pageNumber) || input.pageNumber < 1) {
    throw new VocabularyError("INVALID_PAGE", "Geçersiz sayfa numarası.");
  }
  const sentence = cleanSentence(input.sentence);
  const meaning =
    typeof input.meaning === "string" && input.meaning.trim() ? input.meaning.trim().slice(0, FIELD_LIMITS.meaning) : null;
  const partOfSpeech = isPartOfSpeech(input.partOfSpeech) ? input.partOfSpeech : null;

  const attempt = () =>
    db.$transaction(async (tx) => {
      const pdf = await tx.pDFDocument.findUnique({
        where: { id: input.pdfId },
        select: { id: true, totalPages: true },
      });
      if (!pdf) throw new VocabularyError("PDF_NOT_FOUND", "PDF bulunamadı.");
      if (input.pageNumber > pdf.totalPages) {
        throw new VocabularyError("INVALID_PAGE", "Sayfa numarası PDF'in sayfa sayısını aşıyor.");
      }

      let vocab = await tx.vocabulary.findUnique({
        where: { normalizedWord },
        select: { id: true, exampleSentence: true, meaning: true, partOfSpeech: true },
      });
      let outcome: SaveOutcome;

      if (!vocab) {
        vocab = await tx.vocabulary.create({
          data: { word, normalizedWord, exampleSentence: sentence, meaning, partOfSpeech },
          select: { id: true, exampleSentence: true, meaning: true, partOfSpeech: true },
        });
        outcome = "created";
      } else {
        outcome = "occurrence_added";
        // Mevcut kayıttaki elle girilmiş bilgiler ezilmez; yalnızca boş alanlar doldurulur
        const fill: Prisma.VocabularyUpdateInput = {};
        if (!vocab.exampleSentence && sentence) fill.exampleSentence = sentence;
        if (!vocab.meaning && meaning) fill.meaning = meaning;
        if (!vocab.partOfSpeech && partOfSpeech) fill.partOfSpeech = partOfSpeech;
        if (Object.keys(fill).length > 0) await tx.vocabulary.update({ where: { id: vocab.id }, data: fill });
      }

      const existingOccurrence = await tx.wordOccurrence.findUnique({
        where: {
          vocabularyId_pdfDocumentId_pageNumber: {
            vocabularyId: vocab.id,
            pdfDocumentId: pdf.id,
            pageNumber: input.pageNumber,
          },
        },
        select: { id: true },
      });

      if (existingOccurrence) {
        outcome = "already_recorded";
      } else {
        await tx.wordOccurrence.create({
          data: {
            vocabularyId: vocab.id,
            pdfDocumentId: pdf.id,
            pageNumber: input.pageNumber,
            contextSentence: sentence,
          },
        });
      }

      const row = await tx.vocabulary.findUniqueOrThrow({ where: { id: vocab.id }, select: summarySelect });
      return { outcome, vocabulary: toSummary(row) };
    });

  try {
    return await attempt();
  } catch (error) {
    // Başka bir bağlantı aynı kelimeyi aynı anda kaydettiyse: tekrar dene → mevcut kayda eklenir.
    if (isUniqueViolation(error)) return attempt();
    throw error;
  }
}

/**
 * Okuyucudaki seçim kartı için: kelime sözlükte var mı, bu sayfada zaten kayıtlı mı?
 * (Yalnızca bilgi amaçlı; kayıt sırasında garanti sunucu + DB'dedir.)
 */
export async function lookupWord(
  db: PrismaClient,
  input: { word: string; pdfId?: string; pageNumber?: number },
): Promise<{ vocabulary: WordSummary | null; recordedOnThisPage: boolean }> {
  const normalizedWord = normalizeWord(input.word);
  if (!normalizedWord) return { vocabulary: null, recordedOnThisPage: false };

  const row = await db.vocabulary.findUnique({ where: { normalizedWord }, select: summarySelect });
  if (!row) return { vocabulary: null, recordedOnThisPage: false };

  let recordedOnThisPage = false;
  if (input.pdfId && input.pageNumber) {
    const occ = await db.wordOccurrence.findUnique({
      where: {
        vocabularyId_pdfDocumentId_pageNumber: {
          vocabularyId: row.id,
          pdfDocumentId: input.pdfId,
          pageNumber: input.pageNumber,
        },
      },
      select: { id: true },
    });
    recordedOnThisPage = occ !== null;
  }
  return { vocabulary: toSummary(row), recordedOnThisPage };
}

export type VocabularyUpdate = {
  meaning?: string | null;
  definition?: string | null;
  partOfSpeech?: string | null;
  exampleSentence?: string | null;
  status?: string;
};

function optionalText(value: unknown, limit: number, label: string): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== "string") throw new VocabularyError("INVALID_INPUT", `${label} geçersiz.`);
  const trimmed = value.trim();
  if (trimmed.length > limit) {
    throw new VocabularyError("INVALID_INPUT", `${label} en fazla ${limit} karakter olabilir.`);
  }
  return trimmed.length > 0 ? trimmed : null;
}

/** Kelimenin elle girilen alanlarını günceller. Boş metin null olarak saklanır. */
export async function updateVocabulary(db: PrismaClient, id: string, input: VocabularyUpdate): Promise<WordSummary> {
  const data: Prisma.VocabularyUpdateInput = {};

  const meaning = optionalText(input.meaning, FIELD_LIMITS.meaning, "Türkçe anlam");
  const definition = optionalText(input.definition, FIELD_LIMITS.definition, "İngilizce açıklama");
  const exampleSentence = optionalText(input.exampleSentence, FIELD_LIMITS.exampleSentence, "Örnek cümle");
  if (meaning !== undefined) data.meaning = meaning;
  if (definition !== undefined) data.definition = definition;
  if (exampleSentence !== undefined) data.exampleSentence = exampleSentence;

  if (input.partOfSpeech !== undefined) {
    if (input.partOfSpeech === null || input.partOfSpeech === "") data.partOfSpeech = null;
    else if (isPartOfSpeech(input.partOfSpeech)) data.partOfSpeech = input.partOfSpeech as PartOfSpeech;
    else throw new VocabularyError("INVALID_INPUT", "Geçersiz kelime türü.");
  }
  if (input.status !== undefined) {
    if (!isVocabularyStatus(input.status)) throw new VocabularyError("INVALID_INPUT", "Geçersiz öğrenme durumu.");
    data.status = input.status;
  }

  try {
    const row = await db.vocabulary.update({ where: { id }, data, select: summarySelect });
    return toSummary(row);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      throw new VocabularyError("NOT_FOUND", "Kelime bulunamadı.");
    }
    throw error;
  }
}

/** Kelimeyi, tüm karşılaşmalarını ve öğrenme durumunu siler (DB cascade). */
export async function deleteVocabulary(db: PrismaClient, id: string): Promise<boolean> {
  const result = await db.vocabulary.deleteMany({ where: { id } });
  return result.count > 0;
}
