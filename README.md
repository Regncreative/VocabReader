<p align="center">
  <img src="docs/logo.png" alt="Vocab Reader logo: an open book with one highlighted line" width="96" height="96">
</p>

<h1 align="center">Vocab Reader</h1>

<p align="center">
  <strong>Read English PDFs. Click a word. Keep it.</strong><br>
  A local-first desktop app that turns the PDFs you read into your own dictionary,<br>
  then helps you learn it with spaced repetition and games.
</p>

<p align="center">
  <a href="https://github.com/Regncreative/VocabReader/releases/latest"><img src="https://img.shields.io/github/v/release/Regncreative/VocabReader?style=flat-square&color=7C5CFF&labelColor=1A1442&label=latest%20release" alt="Latest release"></a>
  <img src="https://img.shields.io/badge/Windows-10%20%7C%2011-0078D4?style=flat-square&logo=windows&logoColor=white&labelColor=1A1442" alt="Windows 10 and 11">
  <img src="https://img.shields.io/badge/Electron-45-47848F?style=flat-square&logo=electron&logoColor=white&labelColor=1A1442" alt="Electron">
  <img src="https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=nextdotjs&logoColor=white&labelColor=1A1442" alt="Next.js">
  <img src="https://img.shields.io/badge/data-stays%20on%20your%20PC-12B5A6?style=flat-square&labelColor=1A1442" alt="Your data stays on your PC">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-22C55E?style=flat-square&labelColor=1A1442" alt="MIT"></a>
</p>

<p align="center">
  <a href="https://github.com/Regncreative/VocabReader/releases/latest"><strong>Download for Windows</strong></a>
  ·
  <a href="#features"><strong>Features</strong></a>
  ·
  <a href="#for-developers"><strong>Build from source</strong></a>
</p>

<p align="center">
  <img src="docs/screens/dashboard.png" alt="Vocab Reader dashboard: daily goal, streak, recently saved words and quick games" width="900">
</p>

<p align="center">
  <img src="docs/screens/reader.png" alt="The PDF reader: dictionary words highlighted in yellow, fading as you see them more often" width="290">
  &nbsp;
  <img src="docs/screens/games.png" alt="Games: flip cards, quick quiz, memory match, spelling, fill the blank, sentence builder" width="290">
  &nbsp;
  <img src="docs/screens/vocabulary-light.png" alt="Your dictionary as flip cards, light theme" width="290">
</p>

> The app's interface is in **Turkish**: it is built for Turkish speakers learning English. Words are translated English → Turkish.

---

## Contents

- [What is Vocab Reader?](#what-is-vocab-reader)
- [Features](#features)
- [Screenshots](#screenshots)
- [Install](#install)
- [Privacy](#privacy)
- [For developers](#for-developers)
- [How it is built](#how-it-is-built)
- [Roadmap](#roadmap)
- [Releases and updates](#releases-and-updates)
- [Credits](#credits) · [License](#license)

---

## What is Vocab Reader?

Reading in a second language means stopping every few lines for a word you don't know, looking it up somewhere else, and forgetting it by next week.

**Vocab Reader** keeps all of that in one place. Open a PDF, **click any word** and you see its Turkish translation at once: a **green** box if it's new to you, a **red** one if it's already in your dictionary. Press **S** and the word is saved together with the sentence and the page it came from. Saved words come back as **spaced-repetition** reviews and **six games**, and every page you read quietly counts how often you meet each word.

It starts with the **Oxford 3000** (the most important English words, with Turkish meanings and CEFR levels A1–C1) so the dictionary is useful on day one.

## Features

**Read**

- **Click to look up**: one click selects a word in the PDF; double-click and drag still work
- **Instant translation**: green box for new words with alternative meanings to choose from, red box for words you already have; cached translations keep working offline
- **Words light up**: dictionary words are highlighted in yellow on the page. The more often you've seen a word, the fainter its highlight; after 500 sightings it disappears, because you know it
- **Seen counter**: staying on a page for a few seconds counts the words on it (once per page per day)
- **Only real English**: proper nouns and words from other languages are recognised and not added to your dictionary
- **Remembers your place**: every PDF reopens where you stopped; drag a PDF anywhere into the window to open it

**Collect**

- **Your dictionary**: search, filter by status (new, learning, learned, due, forgettable) and by **CEFR level**, browse A–Z like a printed dictionary or as **flip cards**
- **No duplicates**: every word exists once; each new page it appears on is added to it, with the sentence
- **Word details**: meaning, part of speech, English definition, example sentence, every page it appeared on, pronunciation 🔊
- **Oxford 3000 built in**, plus one-click Turkish meanings and example sentences for words that lack them

**Learn and play**

- **Spaced repetition (SM-2)**: flashcards, EN → TR and TR → EN tests, a daily review queue
- **Kart Çevir**: 3D flip cards, endless
- **Hızlı Quiz**: 10 timed questions, four colored answers, points for speed and streaks
- **Hafıza Eşleştir**: memory game, match each word with its meaning
- **Yaz Bakalım**: see the Turkish, type the English; letter boxes, hints and Wordle-style feedback
- **Boşluk Doldur**: fill the missing word in a real sentence
- **Cümle Kur**: rebuild the English sentence from its Turkish translation, with tiles or by typing
- **Forgettable Words**: everything you got wrong, until you get it right
- **XP, levels, daily goal and streaks**, best scores, confetti, sounds (can be muted)

**Plus**

- **Dashboard and statistics**: daily goal, recently saved words, 7-day activity, 12-week heatmap, hardest and most-seen words
- **Dark and light themes**, following Windows
- **Automatic updates** from GitHub Releases
- **Works offline**: only translation and example sentences need the internet

## Screenshots

<p align="center">
  <img src="docs/screens/vocabulary.png" alt="Dictionary sorted A–Z with CEFR level badges" width="440">
  &nbsp;
  <img src="docs/screens/statistics.png" alt="Statistics: streaks, accuracy, 12-week heatmap, game records" width="440">
</p>
<p align="center">
  <img src="docs/screens/quiz.png" alt="Quick quiz start screen" width="440">
  &nbsp;
  <img src="docs/screens/spell-light.png" alt="Spelling game: type the English word, light theme" width="440">
</p>
<p align="center">
  <img src="docs/screens/library.png" alt="PDF library as a bookshelf" width="440">
  &nbsp;
  <img src="docs/screens/dashboard-light.png" alt="Dashboard, light theme" width="440">
</p>

## Install

1. Download **`Vocab-Reader-Setup-<version>.exe`** from the **[latest release](https://github.com/Regncreative/VocabReader/releases/latest)**
2. Run it. The installer is not code-signed yet, so Windows SmartScreen may say *"Windows protected your PC"*: choose **More info → Run anyway**
3. Pick a folder (no administrator rights needed); a desktop and Start menu shortcut are created
4. Open a PDF with **PDF aç** or drag one into the window, and click a word

Your data lives in `%APPDATA%\Vocab Reader\data` (database and copies of your PDFs) and is kept when you uninstall. To back it up, copy that folder while the app is closed. *Dosya → Veri klasörünü aç* (press `Alt` for the menu) opens it.

## Privacy

- No account, no telemetry, no analytics.
- Everything is stored on your PC in one SQLite database and a folder of PDFs.
- The app's server listens on `127.0.0.1` only; nothing is reachable from other machines.
- Only the **word or sentence** you look up is sent to Google Translate (to translate it and fetch examples); results are cached locally. Your PDFs never leave your PC.
- Update checks ask GitHub Releases whether there is a newer version.

## For developers

Requires Windows 10/11 and [Node.js 24](https://nodejs.org).

```bash
npm install
npm run setup
npm run dev
```

Open http://localhost:3000. `npm run setup` creates the database in `data/`, applies migrations and copies the pdf.js worker files.

| Command | What it does |
| --- | --- |
| `npm run dev` | Web app with hot reload (http://localhost:3000) |
| `npm run desktop:dev` | Desktop window on top of the running dev server |
| `npm run desktop:prepare` | Production server + bundled Node runtime in `.desktop/` |
| `npm run desktop:start` | Run the prepared app in a desktop window without installing |
| `npm run desktop:package` | Build the Windows installer into `dist-desktop/` |
| `npm run desktop:release` | Build and publish a GitHub release (installed apps update to it) |
| `npm run desktop:icon` | Make the logo and app icons from `scripts/make-icon.mjs` |
| `npm test` | Vitest: normalization, duplicate detection, SM-2, games, migrations, PDF service … |
| `npm run typecheck` / `npm run lint` | TypeScript and ESLint |
| `npm run db:migrate` | Create a migration after a schema change (stop the dev server first) |

Stop the dev server before `desktop:prepare`, `desktop:package` or `npm run build`. Set `VOCAB_TRANSLATION=off` to run without the translation service.

### Tech stack

- **Next.js 16** (App Router, Server Actions, Cache Components), **React 19**, **TypeScript**
- **Tailwind CSS 4**, **Zustand**; fonts bundled locally (Inter, Newsreader)
- **SQLite** with **Prisma 7** and **better-sqlite3**
- **pdf.js** for rendering, a virtualized reader and a selectable text layer
- **Electron 45** with **electron-builder** (NSIS) and **electron-updater**
- **Vitest** for tests

## How it is built

```text
┌───────────────────────────────────────────────┐
│          Vocab Reader.exe (Electron)          │
│   window · splash · menu · auto-update        │
└───────────────────────┬───────────────────────┘
                        │ starts, then shows
┌───────────────────────▼───────────────────────┐
│   Next.js server on 127.0.0.1 (bundled Node)  │
│   pages · Server Actions · PDF and file API   │
│   SM-2 · games · translation cache · migrator │
└───────────────────────┬───────────────────────┘
                        │
┌───────────────────────▼───────────────────────┐
│     %APPDATA%\Vocab Reader\data               │
│     vocab-reader.db (SQLite) · pdfs/          │
└───────────────────────────────────────────────┘
```

The web app is unchanged inside the desktop app: Electron starts the Next.js standalone server with its own Node.js runtime (so the native SQLite module always matches) and shows it in a window. The database creates and migrates itself on first start. Details and decisions are in [ARCHITECTURE.md](ARCHITECTURE.md).

### Project structure

```text
desktop/          Electron main process, preload, splash screen, app icon
docs/             Logo and README screenshots
prisma/           Schema and migrations
scripts/          Desktop build, release, icon and pdf.js asset helpers
src/
  app/            Pages, Server Actions and API routes (reader, vocabulary, learning, games …)
  components/     UI: reader, vocabulary, games, layout
  data/           Oxford 3000 word list (Turkish meanings, CEFR levels)
  lib/            Pure logic: normalization, SM-2, games, lexicon, gamification
  server/         Database, migrator, services, queries, translation providers
  stores/         Zustand stores
tests/            Vitest
```

## Roadmap

- [x] PDF reader, instant translation, duplicate-free dictionary
- [x] Spaced repetition (SM-2), flashcards and tests
- [x] Games, XP, levels and streaks
- [x] Oxford 3000, CEFR levels, seen-count highlights, writing and sentence games
- [x] Windows desktop app with automatic updates
- [ ] Speaking practice: say the word, check the pronunciation
- [ ] Better voices for pronunciation (downloaded once, offline after)
- [ ] English interface
- [ ] Code signing
- [ ] Import and export of word lists

## Releases and updates

Installed copies check [GitHub Releases](https://github.com/Regncreative/VocabReader/releases) a few seconds after start and every six hours. A new version downloads in the background; when it is ready the app offers to restart, otherwise it installs when you close the app. *Dosya → Güncellemeleri denetle…* checks right away. Your data is not touched by updates.

To publish a version: raise `version` in `package.json`, then run `npm run desktop:release` (needs the [GitHub CLI](https://cli.github.com) signed in). It builds the installer and uploads it with `latest.yml`, which installed apps read.

## Credits

- Word list: the **Oxford 3000** as published by Oxford University Press; Turkish meanings from a community-made [Oxford 3000 TR–EN list](https://gist.github.com/CagriAldemir/b5313cc134c07dc9c41951999252231b), CEFR levels and parts of speech from [ivansaul/Oxford](https://github.com/ivansaul/Oxford). The list belongs to its authors and is included for learning.
- Translations and examples come from Google Translate's public endpoint; it is unofficial and may change.
- [pdf.js](https://github.com/mozilla/pdf.js) by Mozilla.

## License

[MIT](LICENSE) © Regncreative
