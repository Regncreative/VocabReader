# Vocab Reader — Mimari

Kişisel kullanım için, tamamen yerelde (localhost) çalışan PDF okuma + kelime öğrenme uygulaması.

## 1. Teknoloji kararları

| Katman | Seçim | Not |
|---|---|---|
| Framework | Next.js 16.4 (App Router, Turbopack) | `cacheComponents` açık: DB okuyan bileşenler `await connection()` + `<Suspense>` ile istek anında render edilir |
| Dil | TypeScript (strict) | |
| Stil | Tailwind CSS v4 | Semantik token'lar `src/app/globals.css` içinde; fontlar Inter + Newsreader (yerel paket) |
| ORM | Prisma 7.10 | Prisma 7 driver adapter zorunlu: `@prisma/adapter-better-sqlite3` |
| Veritabanı | SQLite (better-sqlite3) | Tek dosya: `data/vocab-reader.db`, WAL modu, foreign key açık |
| PDF | pdfjs-dist 6.5 | İstemcide görüntüleme + metin katmanı; sunucuda (legacy build) yükleme doğrulaması ve sayfa sayısı |
| İstemci durumu | Zustand 5 | Yalnızca arayüz durumu (panel açık/kapalı, okuyucu durumu). Kalıcı veri DB'de |
| Test | Vitest 5 | Saf fonksiyonlar + gerçek SQLite üzerinde bütünlük testleri |

Bilinçli olarak eklenmeyenler: UI kit, ikon kütüphanesi, clsx, form kütüphanesi, Google Fonts
(fontlar npm paketinden yerelde sunulur; çevrimdışı çalışır).

## 2. Klasör yapısı

```
prisma/
  schema.prisma            Veri modeli (tek doğruluk kaynağı)
  migrations/              Sürümlenmiş SQL migration'ları
prisma.config.ts           Prisma CLI ayarı (DB konumu VOCAB_DATA_DIR ile değiştirilebilir)
scripts/
  copy-pdfjs-assets.mjs    pdf.js worker/cmap/font/wasm dosyalarını public/pdfjs'e kopyalar (postinstall)
data/                      ← KULLANICI VERİSİ (git'e girmez)
  vocab-reader.db          SQLite
  pdfs/<uuid>.pdf          Yüklenen PDF'lerin kopyaları
public/pdfjs/              Üretilir (git'e girmez): pdf.js çalışma zamanı dosyaları
src/
  app/                     Rotalar (yalnızca sayfa kompozisyonu, iş mantığı yok)
    page.tsx               Dashboard
    @panel/                Sağ panelin içeriği (paralel route): vocabulary/, reader/[id]/, [...catchAll]/, default
    library/               Kütüphane + silme Server Action'ı
    reader/[id]/           PDF okuyucu
    vocabulary/            Kelime listesi + kelime Server Action'ları (kaydet, sorgula, düzenle, sil)
    learning/              Genel bakış + tekrar Server Action'ları; learning/session/ çalışma oturumu
    statistics/ settings/
    api/pdfs/              POST: PDF yükleme (ham gövde, diske akış)
    api/pdfs/[id]/file/    GET: PDF'i diskten akıtır (HTTP Range)
    api/pdfs/[id]/position/ POST: okuma pozisyonu (fetch keepalive + sendBeacon)
    error.tsx, not-found.tsx
  components/
    layout/                Sidebar, sağ panel, panel düğmesi, store hydrator
    ui/                    Tasarım sistemi bileşenleri (Button, Page, EmptyState, Stat, ikonlar…)
    library/               Yükleme ve silme düğmeleri
    learning/              Çalışma oturumu (flashcard, çoktan seçmeli testler, özet)
    reader/                Okuyucu: pdf.js yükleyici, sayfa, araç çubuğu, seçim kartı, pozisyon kaydı
    vocabulary/            Arama, kelime detay paneli ve düzenleme formu, son kelimeler
    panel/                 Sağ panelin varsayılan içeriği
  lib/                     Saf, ortam bağımsız kod (istemci + sunucu)
    normalize.ts           Kelime normalizasyonu (duplicate detection'ın temeli)
    text.ts                Seçimin geçtiği cümleyi bulma
    reader-layout.ts       Sanallaştırılmış okuyucunun yerleşim hesapları
    vocabulary.ts          Durumlar, kelime türleri, filtreler, alan sınırları
    vocabulary-url.ts      Vocabulary sayfasının URL durumu
    srs/sm2.ts             SM-2 algoritması (saf)
    learning.ts            Modlar, günlük sınırlar, seçenek üretimi, tohumlu karıştırma
    format.ts, cn.ts
  server/                  Yalnızca sunucuda çalışan kod
    paths.ts               Veri klasörü konumları
    db.ts                  PrismaClient tekil örneği + PRAGMA'lar
    http.ts                Range ayrıştırma, aynı-origin (CSRF) kontrolü
    pdf/inspect.ts         PDF doğrulama + sayfa sayısı
    dictionary/            Sözlük sağlayıcı arayüzü (v1'de sağlayıcı yok)
    queries/               Okuma sorguları (db parametre alır → test edilebilir)
    services/              Yazma işlemleri: pdf-service (içe aktarma, silme, pozisyon),
                           vocabulary-service (kaydetme + duplicate detection, düzenleme, silme),
                           learning-service (tekrar cevabı: SM-2 + durum + ReviewLog)
  stores/                  Zustand: ui-store (panel), reader-store (zoom tercihi, seçim + sözlük durumu)
  generated/prisma/        Prisma tarafından üretilir (git'e girmez)
tests/                     Vitest testleri (+ helpers: test DB, PDF üretici)
```

### Katman kuralları

1. **`app/` ince kalır.** Sayfalar veriyi `server/queries` üzerinden okur, yazmayı Server Action →
   `server/services` üzerinden yapar. SQL/Prisma çağrısı doğrudan sayfada yazılmaz.
2. **`server/queries` ve `server/services` Next.js'e bağımlı değildir.** `PrismaClient` parametre
   olarak alınır; böylece testlerden ve ileride dışa aktarma/yedekleme betiklerinden çağrılabilir.
   `connection()`, `revalidatePath` gibi Next API'leri yalnızca `app/` katmanında kullanılır.
3. **`lib/` saf kalır.** Node API'si veya DB erişimi içermez; istemcide de çalışır.
4. **Zustand'da kalıcı veri tutulmaz.** Kelimeler, PDF'ler, ilerleme her zaman DB'den okunur.

## 3. Veri modeli

```
PDFDocument 1 ──< WordOccurrence >── 1 Vocabulary 1 ── 0..1 LearningProgress
                                         Vocabulary 1 ──< ReviewLog
```

| Model | Önemli alanlar | Kısıtlar |
|---|---|---|
| `PDFDocument` | filename, filePath (data/pdfs'e göre), fileHash, totalPages, lastReadPage, lastOpenedAt | `fileHash` UNIQUE (aynı PDF iki kez eklenmez), `filePath` UNIQUE |
| `Vocabulary` | word (gösterim), **normalizedWord**, meaning (TR), definition (EN), partOfSpeech, exampleSentence, status, isForgettable, forgottenCount, lastForgottenAt | **`normalizedWord` UNIQUE** |
| `WordOccurrence` | vocabularyId, pdfDocumentId, pageNumber, contextSentence | **UNIQUE(vocabularyId, pdfDocumentId, pageNumber)** |
| `LearningProgress` | easeFactor (2.5), interval (gün), repetitions, nextReviewAt, lastReviewedAt | `vocabularyId` UNIQUE |
| `TranslationCache` | normalizedWord (PK), translation, alternatives (JSON), partOfSpeech, source | anlık çeviri önbelleği |
| `ReviewLog` (Phase 4) | reviewedAt, mode (FLASHCARD/EN_TR/TR_EN), quality, correct, wasNew, intervalBefore/After, easeFactor | kelime silinince cascade |
| `PracticeLog` | vocabularyId, game (flip/quiz/match/forgettable), correct, points (XP), createdAt | kelime silinince cascade; XP, seri ve günlük hedef buradan hesaplanır |
| `GameScore` | game, score, correct, total, bestCombo, durationMs, createdAt | biten oyun turları; rekorlar |
| `PageView` | pdfDocumentId, pageNumber, day (YYYY-MM-DD) | UNIQUE(pdf, sayfa, gün): görülme sayımı sayfa başına günde bir kez |
| `SentenceTranslation` | sentence (PK), translation, source | Cümle Kur için EN→TR cümle çevirisi önbelleği |

`Vocabulary` ayrıca `cefr` (Oxford seviyesi a1–c1), `origin` ("pdf" | "oxford3000") ve `seenCount` (okunan sayfalarda kaç kez geçtiği) alanlarını taşır.

Türetilen bilgiler ayrıca saklanmaz (tutarsızlık riski olmasın diye):
- **Kaynak PDF / ilk görüldüğü sayfa** → en eski `WordOccurrence`
- **Tekrar görüldüğü sayfalar** → diğer `WordOccurrence` kayıtları
- **Toplam karşılaşma** → `WordOccurrence` sayısı
- **Tekrar edilmesi gerekenler** → `LearningProgress.nextReviewAt <= now` (bir `status` değeri değildir)

`LearningProgress` kelime kaydedilirken oluşturulmaz; ilk tekrar cevabında (Phase 4) oluşur.
Böylece hiç çalışılmamış kelimeler "Yeni", tekrar zamanı gelmiş olanlar "Tekrar edilecek" olarak
ayrışır.

Silme davranışı (DB seviyesinde `ON DELETE CASCADE`):
- Kelime silinirse → karşılaşmaları ve öğrenme durumu silinir.
- PDF silinirse → yalnızca o PDF'teki karşılaşmalar silinir, **kelime korunur**.

İleride eklenecek modeller (ihtiyaç doğduğu aşamada migration ile):
- `AppSetting` (Phase 5): günlük hedef gibi anahtar/değer ayarları.

## 4. Duplicate detection — üç katmanlı garanti

1. **Normalizasyon (`src/lib/normalize.ts`)**: NFKC → görünmez karakter temizliği → satır sonu
   tirelemesi birleştirme → tipografik kesme/tire → boşluk sadeleştirme → kenar noktalaması
   temizliği → locale bağımsız küçük harf. Kök bulma yok (`work` ≠ `working`).
2. **Sunucu servisi** (`server/services/vocabulary-service.ts → saveWordOccurrence`): İstemciden
   gelen kelime sunucuda yeniden normalize edilir. Tek bir transaction içinde: PDF ve sayfa
   doğrulanır → kelime `normalizedWord` ile bulunur ya da oluşturulur → (kelime, PDF, sayfa)
   karşılaşması yoksa eklenir. Sonuç açıkça bildirilir: `created` · `occurrence_added` ·
   `already_recorded`. Eşzamanlı bir kayıt P2002'ye yol açarsa işlem bir kez daha denenir ve
   mevcut kayda eklenir. Gösterim formu (`word`) ilk kaydedildiği hâliyle kalır; ilk cümle örnek
   cümle olur ve sonraki kayıtlar onu ezmez (her karşılaşmanın kendi cümlesi ayrıca saklanır).
3. **Veritabanı**: `UNIQUE(normalizedWord)` ve `UNIQUE(vocabularyId, pdfDocumentId, pageNumber)`.
   Uygulama kodunda hata olsa bile mükerrer kayıt fiziksel olarak oluşamaz.

İstemci tarafındaki kontrol (`lookupWord`) yalnızca seçim kartında "Sözlüğünde yok / 2 karşılaşma /
bu sayfada kayıtlı" bilgisini erken göstermek içindir; doğruluk garantisi sunucu ve DB'dedir.

## 4b. Kelime sistemi arayüzü (Phase 3)

**Okuyucu kartı** (`components/reader/selection-card.tsx`): Seçim yapılınca kelimenin sözlükteki
durumu sorulur. Aksiyonlar: **Kelimeyi kaydet** (S), **Anlamını göster** (M) — kayıtlı ve anlamı
boşsa kart içinden hızlıca Türkçe anlam eklenebilir — ve kayıtlıysa **Sözlükte görüntüle**. Aynı kart
sağ panelde de gösterilir; durum ortak Zustand store'dadır. Geç gelen sunucu yanıtı, kullanıcı bu
arada başka kelime seçtiyse yok sayılır.

**Vocabulary sayfası**: Arama (kelime + Türkçe anlam), filtreler (Tümü · Yeni · Öğreniliyor ·
Öğrenildi · Tekrar edilecek, sayılarıyla), 100'erli sayfalama. Tüm durum URL'dedir
(`?q=&filter=&limit=&word=`): geri/ileri, yenileme ve bağlantılar doğru çalışır.

**Sağ panel = paralel route** (`app/@panel/*`): Kök layout panel içeriğini rotaya göre alır.
`@panel/vocabulary` seçili kelimenin detayını (karşılaşmalar, sayfa bağlantıları, düzenleme formu,
silme), `@panel/reader/[id]` seçili kelimeyi, diğer rotalar (`[...catchAll]`, `page`, `default`)
son kaydedilenleri gösterir. `[...catchAll]` istemci tarafı geçişlerde eski detayın panelde
kalmasını önler.

**Detay sayfa bağlantıları**: `/reader/<pdf>?page=N` okuyucuyu o sayfada açar. Okuyucunun React
`key`'i yalnızca PDF ve bu parametreye bağlıdır; kelime kaydından sonraki sunucu yenilemesi
okuyucuyu yeniden yüklemez.

## 4c. Öğrenme sistemi (Phase 4)

Learning modülü PDF okuyucu ve kelime yöneticisinden bağımsızdır; yalnızca `Vocabulary`,
`LearningProgress` ve `ReviewLog` tablolarını kullanır.

**SM-2** (`lib/srs/sm2.ts`, saf fonksiyon): Bildim = kalite 4, Bilemedim = kalite 2.
Doğru cevaplarda aralık 1 → 6 → aralık × EF gün; yanlışta tekrar sayısı sıfırlanır ve aralık 1 gün
olur. EF = EF + (0.1 − (5−q)(0.08 + (5−q)·0.02)), en az 1.3. Bildim EF'yi değiştirmez, Bilemedim
0.32 düşürür.

**Cevap kaydı** (`learning-service → recordReview`, tek transaction): SM-2 uygulanır,
`LearningProgress` oluşturulur/güncellenir, durum güncellenir ve `ReviewLog` yazılır.

**Durumlar**: Yeni (hiç çalışılmadı) → ilk cevaptan sonra Öğreniliyor → aralık 21 güne ulaşınca
Öğrenildi. Oturumdaki "Öğrenildi olarak işaretle" ya da detay panelindeki durum seçici ile de
işaretlenebilir. Öğrenilmiş kelimeler tekrar sırasına alınmaz; kullanıcı durumu geri alırsa yeniden
girer.

**Günlük tekrar listesi** (`queries/learning.ts`): Öğrenilmemiş ve tekrar zamanı gelmiş kelimeler
(en eski önce) + hiç çalışılmamış kelimelerden günde en fazla 10 tanesi (bugün `ReviewLog.wasNew`
ile başlananlar düşülür). Oturum en fazla 50 kart; kalanı sonraki oturuma kalır.

**Modlar**: Flashcard (kartı çevir, kendini değerlendir) · İngilizce → Türkçe · Türkçe → İngilizce
(dört seçenekli). Test modları Türkçe anlamı girilmiş kelimeleri kullanır ve en az 4 anlamlı kelime
gerektirir; Learning sayfası eksik olanları açıkça söyler. Yanlış seçenekler diğer kelimelerden
seçilir; sıra kart kimliğiyle tohumlanan deterministik bir üreteçle karıştırılır (sunucu ve
istemci aynı sırayı üretir, hydration uyuşmazlığı olmaz).

**Oturum akışı**: Her kartın ilk cevabı anında sunucuya yazılır (oturum yarıda bırakılsa da
kaybolmaz). Bilinemeyen kart oturum sonuna bir kez daha eklenir; bu pekiştirme denemesi SM-2'yi
etkilemez. Kısayollar: Boşluk çevir/devam, 1 Bilemedim, 2 Bildim, testte 1–4 seçenek, Enter devam.

**Migration notu**: Şema değişikliği uygulanırken uygulama kapalı olmalı (çalışan sunucu SQLite
dosyasını kilitler). Phase 4 öncesinde `data/backups/vocab-reader-before-phase4.db` yedeği alındı
(SQLite backup API'siyle, WAL güvenli).

## 4d. Oyunlar ve oyunlaştırma

SM-2 planından bağımsız pratik. Learning sayfası bir **oyun merkezidir**: oyuncu kartı (seviye, XP
çubuğu, seri, günlük XP hedefi halkası), dört renkli oyun kartı (rekor skorlarıyla) ve anlamı boş
kelimeler varsa **"Otomatik doldur"** şeridi (`fillMissingMeanings`, Google Çeviri; istekler arası
350 ms bekleme ve 429'da bir kez yeniden deneme). SM-2 bölümü bunların altında durur.

| Oyun | Rota | Kurallar |
| --- | --- | --- |
| Kart Çevir | `/learning/practice?game=flip` | 3B çevrilen kart; Bildim → kart sağa, Bilemedim → sola uçar. Sınırsız döngü (`lib/practice-deck.ts`). |
| Forgettable Words | `?game=forgettable` | Yalnızca `isForgettable` kelimeler; Bildim → listeden çıkar. Liste boşalınca biter. |
| Hızlı Quiz | `/learning/quiz` | 10 soru, soru başına 10 sn, 4 renkli seçenek (1–4 / A–D). Yön karışık (EN→TR, TR→EN). En az 4 anlamlı kelime. |
| Hafıza Eşleştir | `/learning/match` | 6 çift kapalı kart; kelime ↔ anlam. Yanlış eşleşme Forgettable'a yazılmaz (hafıza hatası). En az 3 anlamlı kelime. |

- Desteler saf fonksiyonlarla kurulur (`lib/games.ts`: `buildQuiz`, `buildMatchDeck`); çeldiriciler ve
  eşleşme kartları aynı anlamı iki kez içermez. Rastgelelik sunucudan gelen tohumla üretilir
  (hydration uyuşmazlığı yok); "Tekrar oyna" `router.refresh()` ile yeni tohum alır.
- Herhangi bir oyunda bilinemeyen kelime → `isForgettable = true`, `forgottenCount++`.
- Her cevap `PracticeLog`'a XP ile yazılır; biten Quiz/Eşleştir turu `GameScore`'a (rekor tablosu).
  Skor kaydı `revalidatePath` çağırmaz: çağırsaydı mevcut sayfa yenilenip sonuç ekranı sıfırlanırdı.
- **XP ≠ oyun skoru.** XP seviye ve günlük hedef içindir: Kart Çevir 10 (+seri bonusu, en fazla 20),
  Eşleştir çift başına 15, Quiz `round(skor / 50)` (10–20), SM-2'de doğru cevap 10. Sunucu tek cevabı
  en fazla 25 XP ile sınırlar. Quiz skoru: doğru 500 + hız 0–400 + seri bonusu (en fazla 100).
- Seviye eşikleri `50·n·(n−1)` (0, 100, 300, 600 …); seri, PracticeLog + ReviewLog'daki kesintisiz aktif
  günlerdir (bugün henüz çalışılmadıysa seri bozulmuş sayılmaz). Kurallar `lib/gamification.ts`'tedir.
- Oyun kiti (`components/games/game-kit.tsx`): odak modlu oyun çerçevesi, sayarak artan skor, seri
  rozeti, "+15" baloncukları, yıldızlı sonuç ekranı ve konfeti (`lib/confetti.ts`, bağımlılıksız canvas),
  Web Audio ile sentezlenen sesler (`lib/sfx.ts`, ses dosyası yok, çevrimdışı çalışır; aç/kapa tercihi
  saklanır). "Hareketi azalt" tercihinde konfeti ve uçan kelime animasyonu çalışmaz.
- Odak modu sayaçlıdır (`enterFocus` / `leaveFocus`): sayfa geçişinde yeni sayfanın açması eskinin
  kapatmasından önce gelse de sidebar gizli kalır.

**Sözlük animasyonları**: Vocabulary'de Liste / Kartlar görünümü (`?view=cards`): kartlar sırayla
"dağıtılır", tıklanınca 3B çevrilip anlamı gösterir. A–Z harf şeridi (`?letter=a`) baş harfe göre
süzer; kelimesi olmayan harfler pasiftir. Dashboard'da "Günün kelimesi" çevrilen kartı (gün anahtarından
sabit seçim), seviye/seri rozeti ve hızlı oyun kartları vardır. Okuyucuda yeni kelime kaydedilince
kelime sidebar'daki Vocabulary öğesine uçar ve öğe kısa bir vurgu yapar (`lib/fly-to.ts`).

**PDF açma**: Bilgisayardaki (ör. indirilmiş) bir PDF uygulamanın herhangi bir yerine sürüklenip
bırakılabilir ya da sidebar'daki "PDF aç" ile seçilebilir; tek PDF yüklenip okuyucuda açılır. Aynı
PDF zaten kütüphanedeyse hata yerine mevcut kayıt açılır.

## 4e. Oxford 3000, sözlük vurgusu, İngilizce denetimi, yazma oyunları

**Oxford 3000** (`src/data/oxford-3000.json`, 3.836 kelime): Türkçe anlam, kelime türü ve CEFR seviyesiyle
uygulamayla gelir; Settings → "Kelime listesi"nden yüklenir (çevrimdışı). Var olan kelimeler tekrar
eklenmez, yalnızca boş alanları dolar (`wordlist-service.importWordList`). Aynı yerde iki adımlı
onaylı "Tüm kelimeleri sil" vardır. Vocabulary'de seviye filtresi (`?level=a1`) ve kelime satırında
renkli seviye rozeti (`WordBadge`: A1 … C1; seviyesiz, okurken kaydedilmiş kelimede sayfa ikonu).

**Okuyucuda sözlük vurgusu** (`components/reader/highlights.ts`, `lib/lexicon.ts`): metin katmanındaki
sözlük kelimeleri `<mark class="vocab-hl">` ile sarılır. Eşleştirme çekimli biçimleri tanır (works →
work, studied → study, stopped → stop); kayıt/duplicate kuralı değişmez. Opaklık `seenCount`'a göre:
≤10 tam (0,5), 10–500 arası logaritmik azalır, ≥500 vurgu yok. Seçim rengi mor (sarı vurgudan ayrışır).

**Görülme sayımı** (`exposure-service`): okuyucu sözlüğü (`getLexiconAction`, normalizedWord → seenCount)
bir kez yükler (`stores/lexicon-store.ts`). Bir sayfada 2,5 sn kalınca sayfadaki sözlük kelimeleri
sayılır ve `recordPageViewAction` ile gönderilir; sunucu `PageView` UNIQUE(pdf, sayfa, gün) ile sayfayı
günde bir kez sayar, kelime başına sayfada en fazla 100 ekler. Dönen sayılar vurguyu yerinde günceller.

**Tek tıkla seçim**: sürüklemeden yapılan tıklamada tıklanan noktanın altındaki kelime seçilir
(`selection.selectWordAt`, `caretPositionFromPoint`/`caretRangeFromPoint`); çift tıklama ve sürükleme
de çalışır.

**İngilizce denetimi** (`english-check.ts`): sözlüğe yalnızca İngilizce kelime eklenir. Oxford listesinde
(ya da çekimli biçimi) → İngilizce; çeviri servisinde sözlük karşılığı var → İngilizce; servis kelimeyi hiç
tanımıyorsa → İngilizce anlamı yok, eklenmez; kalan durumlarda dil tespiti (`sl=auto`). İnternet yokken
doğrulanamaz ve kayda izin verilir. Okuyucuda gri "İngilizce kelime değil" kutusu çıkar, S çalışmaz;
sunucu `saveWordAction` da aynı kuralı uygular.

**Yazma ve cümle oyunları** (`lib/write-games.ts`):
- **Yaz Bakalım** (`/learning/spell`): Türkçe anlam → İngilizce yazılır. Harf kutuları, ipucu (harf açar,
  −4 XP), iki deneme; ilk yanlışta Wordle tarzı harf geri bildirimi.
- **Boşluk Doldur** (`/learning/cloze`): gerçek cümlede kelimenin yeri boş; cümledeki biçim ya da taban
  kelime kabul edilir. İpucu: Türkçesi.
- **Cümle Kur** (`/learning/builder`): Türkçe çeviri gösterilir; karışık İngilizce kartlar dizilir ya da
  "Yazarak" modunda cümle yazılır (25 XP).
- Cümle kaynağı: kelimenin örnek cümlesi → okurken kaydedildiği PDF cümlesi. Örneği olmayan kelimelere
  "Örnek cümle getir" ile Google'dan İngilizce tanım + örnek gelir (`fillMissingExamples`, 25 kelime/çağrı,
  istekler arası bekleme). Cümle çevirileri `SentenceTranslation`'da önbelleklenir (sonra çevrimdışı).

**Sesli okuma**: `lib/speech.ts` tarayıcının Web Speech API'sini kullanır (ücretsiz, anahtarsız; sistem
sesleri çevrimdışı da çalışır). Okuyucu kartında, kelime detayında ve oyunlarda 🔊 düğmesi; yazma
oyunlarında doğru cevaptan sonra otomatik okunur.

## 5. PDF okuyucu (Phase 2)

**Yükleme** (`POST /api/pdfs`): Gövde ham dosya baytlarıdır (multipart değil). Sunucu akışı
`data/pdfs/.upload-<uuid>.part` dosyasına yazarken aynı anda SHA-256 ve boyut hesaplar (dosya
belleğe alınmaz, üst sınır 512 MB). Ardından: aynı hash varsa 409 + mevcut kaydın id'si → pdf.js ile
doğrulama ve sayfa sayısı → dosya kalıcı adına taşınır → DB kaydı. Herhangi bir adımda hata olursa
yarım dosya bırakılmaz; eşzamanlı aynı yükleme `UNIQUE(fileHash)` ile tek kayda düşer.

**Silme** (Server Action): Önce DB kaydı (karşılaşmalar cascade ile silinir, kelimeler kalır), sonra
dosya. Böylece kayıt asla eksik bir dosyaya işaret etmez. Arayüzde iki adımlı onay vardır.

**Dosya sunumu ve aralıklı yükleme**: `GET /api/pdfs/[id]/file` HTTP Range destekler. Next.js
stream yanıtlarda `Content-Length` başlığını her zaman sildiği için pdf.js aralık desteğini URL
üzerinden algılayamaz. Bu yüzden istemci, DB'deki dosya boyutuyla bir `PDFDataRangeTransport`
kurar ve parçaları (256 KB) kendisi Range isteğiyle getirir; `disableAutoFetch` açıktır.
Ölçüm (600 sayfalık, 1,46 MB PDF): açılışta ~408 KB, 300. sayfaya atlamada +1 parça.

**Çevrimdışı**: pdf.js worker, cmap, standart font, wasm ve ICC dosyaları `public/pdfjs` altından
gelir (`npm install` sonrası otomatik kopyalanır). CDN kullanılmaz.

**Render**: Sürekli kaydırma. Tüm sayfaların yeri hesaplanır (`lib/reader-layout.ts`) ama yalnızca
görünür aralık ± 1 sayfa DOM'a eklenir (600 sayfalık belgede ~4 sayfa). `PdfPage` `memo`'dur ve
yalnızca sayfa/ölçek değişince yeniden çizilir; canvas piksel bütçesi 16 MP ile sınırlıdır (HiDPI'da
keskin, yüksek zoom'da bellek güvenli). Sayfa metinleri belge düzeyinde önbelleğe alınır; zoom
değişince yeniden çıkarılmaz. Sayfa boyutları başlangıçta 1. sayfadan varsayılır, farklı olanlar
çizildikçe düzeltilir. Zoom veya genişlik değişince okunan sayfa ve sayfa içi konum korunur.

**Seçim algılama** (`components/reader/selection.ts`): Seçim tek bir sayfanın metin katmanında
olmalı. Ham metin `cleanSelection` / `normalizeWord` ile temizlenir; metin katmanındaki tüm metin
düğümleri (satır sonları dahil) tek dizgeye çevrilip seçimin konumu bulunur ve `extractSentence`
ile cümle çıkarılır (kısaltma, baş harf, ondalık sayı ve kapanış tırnağı farkındalığıyla). Sonuç
seçimin altındaki küçük kartta ve sağ paneldeki "Seçili kelime" bölümünde gösterilir. Kaydetme ve
anlam aksiyonları Phase 3'te bu karta eklenecek.

**Okuma pozisyonu**: Okuyucu açılınca hemen (`lastOpenedAt`), sayfa değiştikçe 1 sn gecikmeyle,
sekme gizlenirken/kapanırken `sendBeacon` ile kaydedilir. Açılışta `lastReadPage`'e gidilir.

**Kısayollar**: ← / → sayfa, Ctrl + / Ctrl − zoom, Ctrl 0 genişliğe sığdır, Esc seçimi kapat.

**Güvenlik**: Sunucu yalnızca `127.0.0.1`'i dinler (`--hostname 127.0.0.1`); yerel ağdan
erişilemez. Durum değiştiren route'lar, başka bir sitenin tarayıcı üzerinden istek atmasına karşı
`Origin` / `Sec-Fetch-Site` kontrolü yapar. Dosya yolları her zaman `data/pdfs` içine sabitlenir.

## 6. Anlık çeviri

Okuyucuda seçilen kelime için Türkçe karşılık **Google Çeviri'nin herkese açık uç noktasından**
(translate.googleapis.com, client=gtx) alınır (`server/dictionary/google.ts`). Tek kelimelerde
kelime türüne göre alternatif anlamlar da döner. Resmi bir API değildir; ileride değişebilir ya da
engellenebilir.

- **Önbellek**: Sonuçlar `TranslationCache` tablosuna yazılır; aynı kelime için servise tekrar
  gidilmez ve internet yokken önbellekteki kelimeler çalışmaya devam eder. Hatalar önbelleğe yazılmaz.
- **Çevrimdışı / hata**: Kart "çeviri alınamadı" der, anlam elle yazılıp kaydedilebilir.
- **Gizlilik**: Servise yalnızca normalize edilmiş kelime gider (cümle, PDF adı veya kişisel bilgi
  gönderilmez). `VOCAB_TRANSLATION=off` ortam değişkeni çeviriyi tamamen kapatır.
- **Sağlayıcı arayüzü** (`server/dictionary/index.ts`): başka bir kaynak eklemek için
  `DictionaryProvider` uygulayıp `getDictionaryProvider()` içinde döndürmek yeterli.

**Okuyucu kartı kuralları**
- Kelime sözlükte **yok** → **yeşil kutu**: anlık çeviri + kelime türüne göre alternatifler (tıklanınca
  kaydedilecek anlam seçilir) + "Kaydet" (**S**). Kelime seçili anlam ve kelime türüyle kaydedilir.
- Kelime sözlükte **var** → **kırmızı kutu**: yalnızca anlamı (kayıtlı anlam; boşsa anlık çeviri).
  Kaydetme seçeneği yoktur. S kısayolu bu sayfayı kelimenin karşılaşmalarına ekler (duplicate
  oluşmaz, anlam değişmez) — sayfa bazlı karşılaşma takibi korunur.
- Mevcut kelimenin elle girilmiş anlamı/türü hiçbir zaman ezilmez; yalnızca boş alanlar doldurulur.

## 7. Dışa aktarma ve yedekleme hazırlığı

- Tüm veri tek klasörde (`data/`) → yedek = klasör kopyası.
- `server/queries` Next'ten bağımsız olduğu için CSV/Excel dışa aktarma bir route handler veya
  betikten aynı fonksiyonlarla yazılabilir.
- `filePath` göreli tutulur → veri klasörü başka bir yere taşındığında kayıtlar bozulmaz.

## 8. Tasarım sistemi (v2 — "öğrenci stüdyosu")

**Karakter**: canlı ama düzenli bir çalışma masası. Lavanta tonlu yüzeyler, mor ana aksiyon, koyu
çivit kenar çubuğu ve oyunlardan gelen dört renkli palet. Okuma ekranı sade kalır; pano, sözlük,
kütüphane ve oyunlar renklidir. Kelimeler/cümleler serif (Newsreader), arayüz Inter; iki font da
yerelde paketlidir (çevrimdışı çalışır).

**Renk anlamları** (her modülde aynı): mor `game-b`/`accent` = sözlük ve ana aksiyon, turkuaz
`game-c` = öğrenildi/başarı, amber `game-d` = seri/XP/öğreniliyor, mercan `game-a` = tekrar/zor/PDF.
Kelimenin rengi baş harfinden sabit türetilir (`wordColor`, `LetterTile`): aynı kelime her ekranda
aynı renktedir.

**Token'lar** (`globals.css`, açık + koyu): `canvas, subtle, hover, selected, reader, elevated, fg,
muted, faint, line, line-strong, accent(-hover/-fg/-soft), highlight, status-*, danger, game-a…d,
game-ink, game-bg`; kenar çubuğu için `sidebar, side-fg/muted/faint/hover/active/line` (iki temada da
koyu); gölgeler `shadow-xs/card/popover/page`; hareket `animate-pop-in/fade-in/rise-in/deal/pop/
shake/wiggle/glow/float-up` ve 3B kart yardımcıları (`perspective, preserve-3d, backface-hidden,
rotate-y-180`). "Hareketi azalt" tercihinde konfeti ve uçan kelime çalışmaz.

**Kurallar**
- Kartlar 16–24px köşeli, `shadow-card` + 1px halka; büyük aksiyonlar "basılabilir" alt gölgeli.
- Boşluk: 4px taban; sayfa yatay 24/40px, bölümler arası 24–36px.
- Etkileşim: hover'da hafif yükselme (`-translate-y`), odakta 2px aksan halkası, basılı 1px aşağı.
- Dar alanlarda ızgaralar konteyner sorgusu ya da `auto-fit` ile kendini ayarlar (sağ panel açıkken
  taşma olmaz).

**Bileşenler** (`components/ui`): `Button/ButtonLink`, `Kbd`, `Page`, `PageHeader` (renkli ikon karesi),
`Section`, `Card`, `StatTile`, `EmptyState`, `Metric`, `ProgressBar`, `Skeleton`, `Segmented`,
`StatusBadge` (renkli hap); sözlük için `LetterTile`, `WordChipCard`, `WordCardGrid` (çevrilen kartlar).

**Ekranlar**
- **Sidebar** (koyu çivit): marka, oyuncu kartı (seviye, XP çubuğu, seri, günlük XP), "PDF aç",
  modül renginde ikon kareli gezinme ve sayılar, "Okumaya devam et" kitap kartı, Settings + panel.
  Dar ekranda yalnızca ikonlar.
- **Dashboard**: mor gradyan kahraman alanı (selam, CTA'lar, günlük XP halkası, seri, kart hedefi),
  4 sayı kartı, yatay kayan **Son kaydedilenler** kartları (kaynak PDF/sayfa, "ne zaman"), okumaya
  devam (kitap kapağı), günün kelimesi, hızlı oyun, 7 günlük yığılı aktivite grafiği (tekrar · oyun ·
  yeni kelime) ve kelime hazinesi halkası + sıradaki kartlar.
- **Vocabulary**: renkli filtre çipleri, araç çubuğu (A–Z şeridi, En yeni / A–Z sıralama, Liste /
  Kartlar). Liste satırları baş harf karesi, kelime türü, anlam, kaynak, görülme ve durum içerir;
  A–Z sıralamada sözlük gibi harf başlıklarıyla gruplanır (`?sort=az`).
- **Sağ panel**: yüzen kart. Kelime detayında renkli kahraman kart (kelime + anlam), 4 bilgi kutusu,
  düzenleme formu ve karşılaşma alıntıları; varsayılan içerik son kaydedilenler.
- **PDF Library**: kitap kapağı ızgarası (dosya adından renk), ilerleme, kelime sayısı, "Bitti" rozeti.
- **Statistics**: seri/XP/doğruluk kartları, 12 haftalık ısı haritası, haftalık eklenen kelime,
  oyun rekorları, en çok zorlanılan ve en sık görülen kelimeler (`server/queries/statistics.ts`).

**Klavye**: Okuyucu S/Esc/←→/Ctrl ± 0 · Vocabulary `/` arama, detayda Ctrl+S · `Ctrl/⌘ + .` sağ
panel · oyunlarda Boşluk/1–4/A–D/Enter.

## 8b. Masaüstü uygulaması (Electron)

**Yaklaşım**: uygulama kodu değişmedi. Next.js `output: "standalone"` ile bağımsız bir sunucu üretilir
(`VOCAB_STANDALONE=1`, `scripts/build-desktop.mjs`) ve Electron penceresi bu yerel sunucuyu gösterir.

```
Vocab Reader.exe (Electron, desktop/main.cjs)
 ├─ açılış ekranı (desktop/splash.html)
 ├─ resources/runtime/node.exe  ── çalıştırır ──▶ resources/server/server.js (Next.js, 127.0.0.1:47615)
 │                                                 └─ VOCAB_DATA_DIR = %APPDATA%\Vocab Reader\data
 └─ BrowserWindow ── http://127.0.0.1:47615 ──▶ sayfalar
```

- **Neden ayrı Node çalışma zamanı?** better-sqlite3 native bir modüldür; hazır derlemeleri Electron 42'ye
  kadar var. Sunucu, derlemeyi yapan Node.js ile (paketlenir, ~80 MB) çalıştığı için native modül her
  zaman uyumludur ve Electron güncel sürümde (45) kalabilir. Paketleme sonunda bir duman testi
  better-sqlite3'ün bu Node ile yüklendiğini doğrular.
- **Port** sabittir (47615) ki tercihler (localStorage, aynı köken) açılışlar arasında korunsun; doluysa
  boş bir port seçilir. Sunucu yalnızca 127.0.0.1'i dinler.
- **Veritabanı**: Prisma CLI pakette yok; `src/server/migrate.ts` ilk bağlantıda bekleyen migration'ları
  uygular (Prisma'nın `_prisma_migrations` tablosu ve SHA-256 checksum'ı ile uyumlu; geliştirmede CLI ile
  karışık kullanılabilir). Tablo yeniden tanımlayan migration'lar cascade silme tetiklemesin diye foreign
  key denetimi işlem dışında kapatılır, sonunda `foreign_key_check` yapılır. Yeni kurulumda Oxford 3000
  otomatik yüklenir (`VOCAB_SEED_OXFORD=0` kapatır).
- **Pakete giren**: `.desktop/server` (standalone + `.next/static` + `public` + migration'lar) ve
  `.desktop/runtime/node.exe`. `data/`, testler ve paket çıktıları izleme dışında tutulur; hazırlama
  betiği pakette .db/.pdf bulursa durur. pdf.js'in Node'da dinamik yüklediği `pdf.worker.mjs`
  `outputFileTracingIncludes` ile eklenir.
- **Pencere**: tek örnek (ikinci açılış mevcut pencereyi öne getirir), boyut/konum hatırlanır, uygulama
  dışı bağlantılar varsayılan tarayıcıda açılır, sandbox + contextIsolation açık. Preload yalnızca
  `window.vocabDesktop` (`openDataFolder`, `info`) açar; Ayarlar'da "Veri klasörünü aç" düğmesi bununla
  görünür. Sunucu beklenmedik kapanırsa hata kutusu günlük dosyasının yerini gösterir
  (`%APPDATA%\Vocab Reader\logs\server.log`).
- **Otomatik güncelleme**: electron-updater, GitHub Releases (`build.publish`: Regncreative/VocabReader).
  Kurulu sürüm açılıştan 8 sn sonra ve 6 saatte bir `latest.yml`'yi denetler; yeni sürüm arka planda
  iner, hazır olunca "Yeniden başlat / Sonra" sorulur (Sonra → kapanırken kurulur). Dosya →
  "Güncellemeleri denetle…" elle denetler; günlük `logs/updater.log`. Yayın: sürümü artır →
  `npm run desktop:release` (kurulum dosyası + blockmap + latest.yml'yi `gh release create` ile yükler).
  Veriler `%APPDATA%`'da olduğu için güncellemeden etkilenmez; veritabanı yeni migration'ları açılışta uygular.
- **Kurulum**: electron-builder, NSIS (kullanıcı başına, klasör seçilebilir, masaüstü kısayolu); native
  yeniden derleme kapalı (`npmRebuild: false`), app.asar'a yalnızca `desktop/` ve tek çalışma zamanı bağımlılığı `electron-updater` girer (web uygulamasının paketleri derleme zamanı bağımlılığıdır, `devDependencies`). İkon
  `scripts/make-icon.mjs` ile üretilir.

## 9. Test stratejisi

- `tests/normalize.test.ts`: normalizasyon kuralları (büyük/küçük harf, noktalama, boşluk,
  tipografik karakterler, PDF artefaktları, geçersiz girdiler, stemming yapılmaması).
- `tests/db.test.ts`: geçici bir veri klasörüne migration uygulanır; UNIQUE kısıtları, foreign
  key'ler, cascade davranışı ve PRAGMA'lar gerçek SQLite üzerinde doğrulanır.
- `tests/pdf-service.test.ts`: içe aktarma (akış, duplicate, eşzamanlı yükleme, geçersiz/büyük
  dosya ve diskte iz kalmaması), pozisyon sıkıştırma, silmenin kelimeleri koruması.
- `tests/inspect.test.ts`, `tests/http.test.ts`, `tests/text.test.ts`, `tests/reader-layout.test.ts`:
  PDF doğrulama, Range/CSRF yardımcıları, cümle çıkarma, sanallaştırma hesapları.
- `tests/vocabulary-service.test.ts`: duplicate detection (spesifikasyon örneği "Although s.3 →
  s.18", harf/noktalama varyantları, aynı sayfa, farklı PDF, work/working, eşzamanlı 5 kayıt),
  örnek cümle kuralı, geçersiz girdiler, güncelleme doğrulaması, silme, arama ve filtreler.
- `tests/vocabulary-url.test.ts`: Vocabulary URL durumunun üretilmesi.
- `tests/translation.test.ts`: Google yanıt ayrıştırma, önbellek, çevrimdışı/bulunamadı durumları.
- `tests/practice.test.ts`: deste karıştırma/tur/yeniden kuyruk, Forgettable kuralları.
- `tests/sm2.test.ts`: SM-2 aralık/EF hesapları, seçenek üretimi, tohumlu karıştırma.
- `tests/learning-service.test.ts`: cevap kaydı ve durum geçişleri (Öğrenildi'ye geçiş, geri
  düşme), oturum sırası, günlük yeni kelime sınırı, oturum boyutu, genel bakış sayıları.
- Her phase sonunda: `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`.
