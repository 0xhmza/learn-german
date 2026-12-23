# Deutschpfad · درب الألمانية

A German-learning platform with a level selector from A1 to C2 and bilingual German-Arabic courses for B1 and B2.

The B1 course follows the grammar progression of *Auf jeden Fall! Deutsch B1.1 / B1.2*. B2 follows telc’s *Einfach weiter! Deutsch B2.1 / B2.2*. The course explanations, examples and exercises are original.

- **51 lessons on 10 grammar islands** (28 from B1.1, 23 for B1.2), grouped by grammar topic instead of by book chapter.
- **B2.1 and B2.2** have 28 grammar lessons, 336 core exercises, 28 worked application questions and 12 chapter vocabulary decks with 96 entries. Every lesson meets a common standard, and the 11 hardest topics get more steps, a table and more free-writing tasks. Lesson 12 opens the exam trainer. [B2 course and audit](docs/telc-b2-course.md), [B2 grammar standard](docs/b2-grammar-standard.md)
- **460 core exercises and 51 additional applications** with worked explanations, plus seven practice sets that combine lessons.
- **Four Sprachbausteine sets** across three difficulty levels, with ten gaps per letter. In Part 1 every gap in the letter is a dropdown with three choices. In Part 2 words are dragged from the shared word list into the gaps (mouse or finger), or placed by tapping a word and then a gap. The Sprachbausteine parts of the mock exams work the same way. [telc Deutsch B1 sample format](https://shop.telc.net/media/catalog/product/file/telc_deutsch_b1_zd_uebungstest_1.pdf)
- **Hören B1** has 24 practice recordings, 4 assessment recordings, and 120 exercises. The original German recordings use Piper voices and work offline. **Mit Serien üben** adds 24 short clips from the German dubs of The Simpsons and SpongeBob, with 72 comprehension, gap-fill and dictation exercises. [Piper](https://github.com/OHF-Voice/piper1-gpl)
- **Karteikarten** (`#karten`, in the side navigation and on the dashboard) has vocabulary, verb, grammar and phrase decks from A1 to C1.
  - Decks and daily reviews follow the level selected in the header. Use the topic filters to narrow the deck list. Each deck shows due cards and mastery.
  - B1 and B2 grammar decks share their review dates with the lessons.
  - Study opens in focus mode. You can flip the card (Space, or tap), take a four-answer quiz, or type the German word, where nouns need their article.
  - You grade each card Nochmal, Schwer, Gut or Leicht (keys 1–4, or swipe on a phone). A Leitner schedule brings it back the same day, tomorrow, or in 3, 7, 14 or 30 days.
  - Articles are coloured by gender, and German is read aloud with the browser's voices. Each round ends with a summary and a retry of the missed cards.
  - The content is in `content/karten/a1.json` … `c1.json`.
- **Hören B2** has six guided recordings with 30 exercises and a three-part Hörcheck with 20 true-or-false statements. Guided practice offers audio excerpts and speed controls. The Hörcheck uses one playback per part, with pause and resume. Both include transcripts and explanations after scoring. The original German recordings use Piper voices and work offline. [Kerstin voice](https://huggingface.co/rhasspy/piper-voices/blob/main/de/de_DE/kerstin/low/MODEL_CARD), [Thorsten voice](https://huggingface.co/rhasspy/piper-voices/blob/main/de/de_DE/thorsten/medium/MODEL_CARD)

- **Hörtraining** (`#hoertraining`, linked from Hören) trains recognising words in connected speech, from A2 to B2. It has a placement check of about 12 minutes and a daily round of 10 to 15 minutes. The drills are:
  - dictation of 60 sentences, with each mistake labelled as a sound, an ending, a word boundary, a number, an unknown or a missing word
  - 13 sound contrasts for Arabic speakers, such as `b/p`, `o/u`, `ie/ei`, vowel length and `-en/-em`
  - numbers, prices, times, dates, years and phone numbers
  - predicting the verb at the end of the sentence
  - everyday reduced forms such as `haste` and `hab's`
  - audio review cards and nine listening texts, each heard for the gist, for details and with the transcript

  A listening profile shows the estimated level, replays, speaking rate and mistake types, and a speed ladder suggests when to go faster. The drills use the browser's German speech voices. `#hoertraining/methode` explains the research behind each drill.
- **Spiele** (`#spiele`, in the side navigation) is the same on every level. **Der, die, das** asks for the article of a noun, **Plural-Profi** for its plural and **Er und sie** for the feminine form of a job, nationality or person. **Verb und Präposition** asks for the fixed preposition of a verb, **Steigern** for the comparative of an adjective and **Gegenteile** for the opposite of a word. Each round has 10 or 20 words up to a chosen level (A1 to C1), answered by choice or by typing (articles by choice only). The feedback names the pattern behind the answer (plural ending, umlaut, `-in`, endings that tell the article). Mistakes go to **Fehler** for review. Nouns come from the flashcard decks, person nouns from `content/games.json`. The **Verben-Gym** moved here from the grammar page (`#spiele/verben-gym`); old links still open it.
- **Three B1 readings** with offline Arabic word glosses, paragraph translations and comprehension checks.
- **156 grammar flashcards** for recalling endings, irregular forms, connector meanings and word order, with spaced review for every lesson.
- **telc Deutsch B1 exam trainer** with 17 named mock exams, saved drafts, scored reading and Sprachbausteine sections, and writing practice. Listening statements are available for practice.
- **telc Deutsch B2 exam trainer** with an original practice set, links to telc’s official mock exam and, on the local server, the imported 609-page exercise archive. Reviewed material offers automatic scoring and explanations. The archive also includes three matching listening recordings from telc Übungstest 1.
- **Dashboard**: progress cards open the six study areas. The current level card opens the level page and appears above the progress cards on phones.
- **Area pages** start with **Hier hast du aufgehört**: the last lesson, writing task or exam part with its date and a button to continue. The **Grammatik** page (`#grammatik`) has the course path: each grammar island is a module whose lessons sit on a vertical path that ends with the module exam. **Schreiben** lists every writing task with its status; **Prüfung** shows the checked exam parts; **Wörter und Sätze** the saved collection.
- **One exam page for every level** (`#model-exams`): exam format, then two views of the same tasks. **Nach Prüfungen** shows progress, filters by source, the model tests and, for B2, the local archive. **Nach Aufgabentypen** has one tab per exam part (Lesen Teil 1 to Schreiben) with every task of that part; copies of the same task are listed once, and buttons lead from one task to the next. B2 opens by task type, B1 by exam, and the browser remembers the choice. What differs between levels is data in `content/exam-levels.json`.
- **Panels you can hide.** The button in the top bar hides the main navigation from 768 px up; phones keep the bottom bar. **Prüfungsteile** hides the index of an open exam. Up to 1100 px wide the index starts closed and opens above the exam, so the exam has the full width. Both choices are remembered in the browser.
- **Levels A1 to C2**: switch in the header or on the level page (`#level`). When the selected level has lessons, its level page also offers a lesson reset.
- **Wörter und Sätze** (`#vokabeln`): tap a German word anywhere on the platform, or select any piece of German text (a word, a sentence, several sentences), and choose **Zur Sammlung**. Cut-off words at the ends of a selection are completed. Words in the readings have the same button in the meaning panel. The text is saved with the date in the browser and included in backups. **Eigenen Eintrag hinzufügen** on this page adds a word or sentence by hand together with your own translation, in any language; typing a saved text again replaces its translation. Your translation is shown instead of the built-in Arabic one, also on the flashcards. Only this page shows the Arabic translation: a whole sentence (or a run of sentences) gets its translation, a part of a sentence gets the meaning of each word and the sentence it comes from. Entries can be marked **Gelernt**; learned entries stay in the collection until they are buried (**Vergraben**) and can be dug up again (**Ausgraben**). Filters show all entries, words, sentences, learned and buried ones. **Mit Karteikarten üben** (`#vokabeln/karten`) studies the collection with the flashcard modes; learned entries come only with „Alle Karten üben“, buried ones never. The button stays hidden while a question is unanswered.
- **Schreiben** (`#schreiben`) links back to the last writing task and shows the status of each task.
- **Lesson player** in the style of mobile course apps: each lesson is a linear sequence of screens. Short explanation slides are followed by a quick check after the rule, the examples and the typical mistake, then the remaining questions and a completion screen with XP, score and streak. One button sits in the bottom bar; after checking, a green or red answer sheet shows the solution. Practice runs use the same player. Escape or ✕ closes it.
- **Mehr Beispiele**: every lesson has a screen with six more everyday sentences before the typical mistake. The rule's words are marked in each sentence, and a tap shows the Arabic translation. The examples on the step screens are translated into Arabic too, and 15 lessons have a new overview table: Genitiv prepositions, diminutive, Partizip I, Partizip I vs II, relative clauses with prepositions, Genitiv and wo/wohin/woher, infinitive with zu, lassen, Passiv Perfekt, Passiv with modal verbs, sodass, obwohl/trotzdem/aber, je … desto, and falls/wenn/ob. The material is in `content/lesson-examples/`, one file per island.
- **All topics** (`#topics`): search, the telc book order, the hide-completed filter and the island map (a boat sails from island to island as you learn).
- **Gamification**: one to three stars per lesson, XP and nine ranks, daily goal and streak, 16 badges, an exam per island to conquer it, and spaced review of answered questions.
- Arabic (right to left) and German interface, light and dark theme, keyboard and screen-reader friendly, works offline.

Part of the [learn-german](docs/repository.md) repository.

## Use it

Open the [grammar website](https://0xhmza.github.io/learn-german/grammar/) or double-click `index.html` in this folder to use it offline. Choose **Hören → Mit Serien üben** to play the built-in clips and answer questions about what you heard.

## Develop it

The development commands require Node.js 22 or later.

Development server (reads the content files directly, no build needed):

```powershell
npm start
```

Open http://127.0.0.1:4180. On Windows you can also double-click `Start-Grammatik.cmd`.

Select **B2 → Prüfung** on the local server to open the imported exercise archive. Select **B2 → Grammatik** to download the two tables of contents. The local scans, publisher audio and reviewed transcriptions live under `../private/telc-b2/`. The static build contains the original B2 course, listening recordings, the complete practice set, and 32 model tests with original Lesen 1–3 and Sprachbausteine 1, plus Sprachbausteine 2 and Schreiben. On the local server their listening parts show a sheet from the archive; elsewhere they say that the sheet is only available locally. Select **B2 → Hören** for guided practice, the Hörcheck and links to the official listening material.

To regenerate the original B2 audio, install `piper-tts` and `numpy` in Python and put FFmpeg on your path. Run `python -m piper.download_voices --download-dir ../.models/piper de_DE-kerstin-low de_DE-thorsten-medium` and `python scripts/prepare-listening-b2.py` from this directory.

The published clip pack lives in `listening-clips/`. The dev server also lists compatible local episodes under **Weitere Folgen auf diesem Gerät**. The Hörcheck supplies the listening score on the dashboard.

To preview new cuts, run `npm run prepare:series` with FFmpeg on your path and a local editorial file at `.listening-private/editorial.json`. The script reads the German dubs and matching transcripts in `../media-player/media` and `../media`. Run `npm run build:series` and open `dist/mit-serien/Deutsch-Grammatik-B1.html` to review the staged pack. To publish an updated pack, copy the selected MP3 files and their matching manifest into `listening-clips/`, run `npm run build`, and copy `dist/Deutsch-Grammatik-B1.html` to `index.html`.

For an offline build, run `npm run build` after `npm install`, then open `dist/Deutsch-Grammatik-B1.html`. It includes B1 and B2 course content, original exercises, the embedded listening packs and the Arabic font.

Progress is stored in the browser (`localStorage`), including unfinished practice and Sprachbausteine attempts and flashcard review dates. Back it up under **Settings → Download backup** and restore it in another browser. The backup is also downloaded by itself on the first visit of each day once there is progress to save; **Settings** can switch this off. Progress from the original `Deutsch-B1.1-Arabic.html` page moves over automatically when the new file can read the original storage. You can also restore the results file exported by that page.

The **All topics** page (search button on the course header) lets you switch between grammar islands and telc book order for the active level. Both views share the same progress. The hide-completed filter applies to the topic lists.

Each lesson opens as a sequence of screens with questions in between. Your place in the lesson is saved, and a finished lesson starts again from the beginning when you open it. The completion screen links to the lesson's flashcards and to a practice round for its mistakes.

## Commands

| Command | What it does |
| --- | --- |
| `npm start` | Development server on port 4180 |
| `npm test` | Engine, content, rendering, lesson flow and server tests |
| `npm run translations` | Lists German texts and words that can be selected but have no Arabic translation in `content/translations/`. With `-- --export <folder>` it writes them as numbered batches, with `-- --import <folder>` it reads translated `*.out.txt` batches back (see below) |
| `npm run test:visual` | Layout, contrast and screenshot tests in a headless Chromium browser (German and Arabic; phone, tablet and desktop); add `-- --update` to accept new baselines. Report in `visual-report/index.html` |
| `npm run validate` | Structural checks for all content |
| `npm run build` | Validate, then write `dist/site/` (hostable) and `dist/Deutsch-Grammatik-B1.html` (single file) |
| `npm run preview` | Serve `dist/` on port 4181 to try the build |
| `npm run new:lesson -- <id> <island> <level> <lektion>` | Create a lesson file with every field to fill in |
| `npm run check:links` | Open every reference link once (needs network) |
| `npm run extract:legacy` | Re-create the 28 B1.1 lesson files from the original page |

## Layout

| Path | Contents |
| --- | --- |
| `content/islands.json` | The ten islands: names, colours, map positions |
| `content/lessons/*.json` | One file per lesson: rule, steps, pitfall, table, links and nine to twelve questions, in Arabic and German |
| `content/lesson-study.json` | Worked comparisons and extra practice questions keyed by lesson ID |
| `content/flashcards.json` | Topic decks keyed by lesson and concept. Each card lists its German prompt, Arabic prompt and short answer. A shared answer gives the German form or pattern. Use `de` and `ar` for explanations that need translation. |
| `content/practice-sets.json` | Curated sets that combine lessons and question types |
| `content/readings.json` | B1 passages with a shared glossary and inline `word{Arabic gloss}` annotations |
| `content/sprachbausteine.json` | Original letters, options and explanations for both exam-style formats |
| `content/telc-b1-model-tests.json` | Model tests with Arabic and German titles, digital reading ads, and a single answer per scored question |
| `content/b2-course.json` | B2 volume and chapter metadata, vocabulary decks, example translations, recall cards, and chapter practice |
| `content/telc-b2-practice.json`, `content/telc-b2-archive.json` | Original B2 practice set (complete, its listening parts use the Hörcheck recordings) and the page index for the local source archive |
| `content/telc-b2-model-tests.json` | 32 B2 model tests merged from 64 partial ones. `from` names the old test, so old links and saved answers still work (see `docs/telc-b2-course.md`) |
| `content/exam-levels.json` | Title, official links and exam times of each level on the exam page |
| `content/games.json` | Masculine and feminine person nouns with Arabic meaning and level, for the game **Er und sie**, and the word lists for **Verb und Präposition**, **Steigern** and **Gegenteile** |
| `src/js/engine/exercises.js` | Groups the tasks of all model tests by exam part. Two tasks are copies when their texts mostly match. In `telc-b2-archive.json`, `same` names the sheet a scan repeats and `copy` the model test section that holds it as text |
| `content/levels.json`, `content/badges.json` | Levels and badge texts |
| `content/sources/` | The original B1.1 page (`legacy/`) and the B1.2 grammar list. The publisher PDF stays local and is git-ignored |
| `content/roadmap.json` | Grammar topic order by chapter, based on the publisher samples listed in `content/levels.json` |
| `src/index.html`, `src/styles/`, `src/fonts/` | Page shell, stylesheets, Noto Sans Arabic (SIL OFL) |
| `src/js/engine/` | Pure logic: grading, runs, progress, XP and badges, spaced review, state migration |
| `src/js/cefr.js` | CEFR levels and course availability |
| `src/js/views/`, `src/js/components/` | Pages (learn tab, module, lesson player, levels, Vokabeln, Schreiben, all topics, profile) and building blocks (course path, side widgets, icons, map, topic index, toasts) |
| `scripts/` | Build, validation, lesson scaffold, link check, legacy extraction |
| `test/` | `node:test` suites |

## Writing a lesson

1. `npm run new:lesson -- my-topic zeiten B1.2 10`
2. Replace every `TODO` in `content/lessons/my-topic.json`. German terms inside Arabic text go between backticks. Question 8 corrects the lesson's `pitfallPair`.
3. Add a worked comparison to `content/lesson-study.json`, short recall cards to `content/flashcards.json`, a bilingual outcome to `content/learning.json`, and include the lesson ID in a set in `content/practice-sets.json`. Keep published card and question IDs stable so review schedules and in-progress attempts can resume.
4. Run `npm run validate`, then check the lesson at http://127.0.0.1:4180/#lesson/my-topic in both languages.

The [grammar platform plan](docs/grammar-platform-plan.md) describes the content model, routes, gamification rules and map geometry in detail.

## Translations

Everything a learner can save needs an Arabic translation, and the test suite fails when one is missing. `content/translations/texts-*.json` maps German sentences to Arabic, `words-*.json` single word forms. `scripts/translations.js` collects the selectable text from the content, the German interface strings and the German terms inside Arabic explanations; gap texts are collected with their answers filled in. Pairs the content already holds (flashcards, extra lesson examples, listening clips, reading glosses, interface strings) are reused. For new content, run `npm run translations -- --export <folder>`, translate each `NAME.in.txt` into `NAME.out.txt` (same numbers, one `number<TAB>Arabic` line per item), then run `npm run translations -- --import <folder>`. The app loads `translations.json` only when the collection is opened; the single-file version embeds it compressed.
