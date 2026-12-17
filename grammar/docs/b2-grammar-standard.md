# B2 grammar: lesson standard and benchmark

Every B2 grammar lesson (`content/lessons/b2-*.json`) meets one standard. Topics that learners find hard get a deeper version. `test/b2-standard.test.js` checks the measurable parts, so a lesson that falls below the standard fails the tests.

## Standard for every topic

| Part | Requirement |
| --- | --- |
| Lead | One or two sentences: what the structure does and when it is used. |
| Steps | 4 steps, each with a step example. The `why` names the form and its function. |
| Explanation | 2 paragraphs: how the form is built, with its variants; then usage and the contrast with similar forms. |
| Pitfall | The most common learner error, shown as a pair of sentences. |
| More examples | 6 to 8 German–Arabic pairs in `lessonExamples`, with the rule marked by `*`. |
| Questions | 12: four each of difficulty 1, 2 and 3. At least 5 cloze, 3 multiple choice, 1 ordering and 2 written transformations. |

Further rules for the questions:

- A cloze gap asks for a word or a form, never a whole sentence copied from a step example.
- Multiple-choice distractors come from typical errors (case, ending, word order, wrong connector), not from random words.
- Each question tests something the others don't. The explanation says why the answer is right, and the hints never give the answer away.
- The `explain`, `hints`, `prompt` and lesson texts exist in German and Arabic. Arabic is a natural translation, not a word list.

## Deeper version for hard topics

These eleven topics get the deeper version: passive (`b2-passiv`), reported speech (`b2-indirekte-rede`), participles as attributes (`b2-partizip-attribute`), nominalisation (`b2-nominalisierung`), subjective modal verbs (`b2-modale-vermutungen`), modal particles (`b2-modalpartikeln`), relative clauses (`b2-relativsaetze`), n-declension (`b2-n-deklination`), Konjunktiv II (`b2-konjunktiv-ii`), modal verbs in the past (`b2-modalverben-vergangenheit`) and Futur II (`b2-futur`).

On top of the standard they have:

- 5 or 6 steps.
- 3 explanation paragraphs.
- A table of forms or contrasts in both languages.
- 8 examples.
- At least 3 written transformations among the 12 questions.

The validator allows at most 12 questions per lesson, so hard topics go deeper in explanation, table and examples rather than in the number of questions.

## Benchmark

| Measure | Before (December 2026) | Standard | Hard topics |
| --- | --- | --- | --- |
| Steps per lesson | 3 | 4 | 5–6 |
| Explanation paragraphs | 1 | 2 | 3 |
| Questions | 9 | 12 | 12 |
| Multiple choice | 1–2 | ≥ 3 | ≥ 3 |
| Ordering tasks | 0 | ≥ 1 | ≥ 1 |
| Written transformations | 1 | ≥ 2 | ≥ 3 |
| More examples | 6 | 6–8 | 8 |
| Table | none | optional | required |

The B1 lessons were the reference point: they average 4.3 steps and about 2,000 characters of German explanation per lesson, against 3 steps and 760 characters in the first B2 pass.
