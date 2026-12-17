// Merges levels, islands, badges and every lesson file into the single
// content object the app loads.
import { readFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const contentDir = path.join(root, 'content');

export const SAMPLE_AUDIO_URL = 'listening-audio/exam-sample.mp3';
export const sampleAudioFile = path.join(contentDir, 'listening-petra.mp3');

const readJson = async file => JSON.parse(await readFile(file, 'utf8'));
// Syncthing can leave conflict copies beside the canonical content files.
const canonical = files => files.filter(name => name.endsWith('.json') && !name.includes('.sync-conflict-')).sort();
const flashLevels = ['a1.json', 'a2.json', 'b1.json', 'b2.json', 'c1.json'];

async function loadFolder(dir, select, read = readJson) {
  const files = select(await readdir(dir));
  return Promise.all(files.map(name => read(path.join(dir, name), name)));
}

async function readLesson(file, name) {
  try {
    const lesson = await readJson(file);
    Object.defineProperty(lesson, 'file', { value: name, enumerable: false });
    return lesson;
  } catch (error) {
    throw new Error(name + ': ' + error.message, { cause: error });
  }
}

export async function assembleContent(dir = contentDir) {
  const files = [
    'levels.json', 'islands.json', 'badges.json', 'lesson-study.json', 'practice-sets.json', 'readings.json',
    'sprachbausteine.json', 'telc-b1-model-tests.json', 'learning.json', 'roadmap.json', 'flashcards.json',
    'writing-b1.json', 'listening-b1.json', 'listening-trainer.json', 'verb-gym.json', 'telc-sprach-feedback.json',
    'b2-course.json', 'telc-b2-archive.json', 'telc-b2-practice.json', 'listening-b2.json', 'telc-b2-model-tests.json',
    'exam-levels.json', 'games.json'
  ];
  const [data, listeningTimings, listeningB2Timings, examples, flashDecks, lessons] = await Promise.all([
    Promise.all(files.map(name => readJson(path.join(dir, name)))),
    readJson(path.join(dir, '..', 'listening-audio', 'timings.json')),
    readJson(path.join(dir, '..', 'listening-audio', 'b2-timings.json')),
    loadFolder(path.join(dir, 'lesson-examples'), canonical),
    loadFolder(path.join(dir, 'karten'), names => flashLevels.filter(name => names.includes(name))),
    loadFolder(path.join(dir, 'lessons'), canonical, readLesson)
  ]);
  const [levels, islands, badges, lessonStudy, practiceSets, readings, sprachbausteine, modelTests, learning,
    roadmap, flashcards, writingCourse, listeningCourse, listenTrainer, verbGym, examFeedback,
    b2, examArchive, b2Practice, listeningB2Course, b2ModelTests, examLevels, games] = data;
  // The B2 course joins the shared level, island, roadmap and flashcard lists.
  levels.push(...b2.levels);
  islands.push(...b2.islands);
  roadmap.push(...b2.roadmap, { chapter: 12, title: 'Fit für die Prüfung', level: 'B2.2', lessons: [], route: 'model-exams' });
  Object.assign(lessonStudy, b2.lessonStudy);
  Object.assign(learning.outcomes, b2.learning.outcomes);
  Object.assign(learning.islands, b2.learning.islands);
  Object.assign(flashcards, b2.flashcards);
  practiceSets.push(...b2.practiceSets);
  flashDecks.find(file => file.level === 'B2').decks.push(...b2.vocabulary);
  const lessonExamples = Object.assign({}, ...examples, b2.lessonExamples);
  learning.examSample.listening.audio = SAMPLE_AUDIO_URL;
  const islandOrder = new Map(islands.map(island => [island.id, island.order]));
  islands.sort((a, b) => a.order - b.order);
  lessons.sort((a, b) => (islandOrder.get(a.island) ?? 99) - (islandOrder.get(b.island) ?? 99) || a.order - b.order);
  const body = { levels, islands, badges, lessons, lessonStudy, practiceSets, readings, sprachbausteine, modelTests, learning, roadmap, flashcards, writingCourse, listeningCourse, listeningTimings, listenTrainer, flashDecks, lessonExamples, verbGym, examFeedback,
    additionalModelTests: [b2Practice], b2ModelTests, examLevels, examArchive, listeningB2Course, listeningB2Timings, games };
  const version = createHash('sha256').update(JSON.stringify(body)).digest('hex').slice(0, 12);
  return { version, ...body };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const content = await assembleContent();
  process.stdout.write(JSON.stringify(content));
}
