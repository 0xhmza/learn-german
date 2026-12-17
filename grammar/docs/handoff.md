# Handoff: B2 exams, B2 grammar standard and games

Date: 17 December 2026. Branch `main`. The data format, tags and routing of the exams are described in [telc-b2-course.md](telc-b2-course.md), the lesson standard in [b2-grammar-standard.md](b2-grammar-standard.md); setup and commands are in the [README](../README.md).

## What is done

| Work | Content |
| --- | --- |
| Games | A **Spiele** section (`#spiele`), the same on every level: article, plural and feminine-form games, 10 or 20 words up to a chosen level, by choice or by typing. The Verben-Gym moved there; old links still open it. Person nouns are in `content/games.json`, the other nouns come from the flashcard decks. |
| Exams | All 32 B2 model tests have original Lesen 1–3 and Sprachbausteine 1 (960 items), with German explanations and Arabic translations. |
| B2 grammar | All 24 B2 lessons meet one standard: 12 questions each (four per difficulty), 6–8 extra examples, and a deeper version with a table for the 11 hardest topics. `test/b2-standard.test.js` enforces it. |

Budgets in `scripts/build.js` were raised: the script from 480 to 512 KB, because the games pushed it to 495 KB, and the single file from 9 to 10 MB, because the exam tasks and their translations pushed it to 9321 KB.

## Where the 32 exams stand

| Exams | Parts that work without the archive | Missing |
| --- | --- | --- |
| All 32 (`b2-telc-02` to `b2-telc-33`) | 6: Lesen 1–3, Sprachbausteine 1 and 2, Schreiben | Hören 1–3 |

On the local server the listening parts show the scanned sheets from `private/telc-b2/`.

## Decisions by the user

- Original tasks for all exams (done).
- Listening is left out. Hören 1–3 stay as pointers to the archive.

## Not verified

- No German teacher has read the new exam items or lessons. Each exam was solved a second time by a separate AI run from a copy without the key. Disagreements were fixed by changing the task, or were the solver's error. This is not an independent human check.
- A few Lesen 3 ads in different exams have similar themes (a first-aid course, an observatory).
- The Arabic translations of the new texts have not been read by a second person.

## Rules to keep

- Never copy, transcribe or publish anything from `private/telc-b2/`. It is git-ignored. New tasks must be original text.
- Leave the `*.sync-conflict-*` files and the branch `b2-local-2026-12-07` alone. Nobody has decided what to do with them.
- Other sessions may edit this folder at the same time. Commit only your own files, and do not stash, reset or switch branches.
- Budgets: the script may use 512 KB, the single file 10 MB (now 9321 KB). Content counts only towards the single file.
- The validator allows 9 to 12 questions per lesson, so B2 lessons are at the cap.

## Commands

Run from `grammar/`:

```powershell
npm run translations -- --export <folder>
npm run translations -- --import <folder>
npm run validate
npm test
npm run build
Copy-Item dist/Deutsch-Grammatik-B1.html index.html
```

The last line matters: `grammar/index.html` is the committed copy of the build.

For the visual check, Edge closes at once on this computer, so use Brave. The full run takes more than ten minutes.

```powershell
$env:BROWSER = "C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe"
node scripts/visual-check.js --no-compare --only=exams,exams-list,exam-part1,exam-part2,games,games-plural
```

## Possible next steps

None of these has been agreed.

1. Have a German teacher read the exams and the B2 lessons.
2. Make original recordings for Hören 1–3. The B2 practice set already has some, made with `scripts/prepare-listening-b2.py`.
3. More games, for example verb prepositions or adjective endings.
