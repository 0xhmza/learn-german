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
    'writing-b1.json', 'listening-b1.json', 'listening-trainer.json', 'verb-gym.json', 'telc-sprach-feedback.json'
  ];
  const [data, listeningTimings, examples, flashDecks, lessons] = await Promise.all([
    Promise.all(files.map(name => readJson(path.join(dir, name)))),
    readJson(path.join(dir, '..', 'listening-audio', 'timings.json')),
    loadFolder(path.join(dir, 'lesson-examples'), canonical),
    loadFolder(path.join(dir, 'karten'), names => flashLevels.filter(name => names.includes(name))),
    loadFolder(path.join(dir, 'lessons'), canonical, readLesson)
  ]);
  const [levels, islands, badges, lessonStudy, practiceSets, readings, sprachbausteine, modelTests, learning,
    roadmap, flashcards, writingCourse, listeningCourse, listenTrainer, verbGym, examFeedback] = data;
  const lessonExamples = Object.assign({}, ...examples);
  learning.examSample.listening.audio = SAMPLE_AUDIO_URL;
  const islandOrder = new Map(islands.map(island => [island.id, island.order]));
  islands.sort((a, b) => a.order - b.order);
  lessons.sort((a, b) => (islandOrder.get(a.island) ?? 99) - (islandOrder.get(b.island) ?? 99) || a.order - b.order);
  const body = { levels, islands, badges, lessons, lessonStudy, practiceSets, readings, sprachbausteine, modelTests, learning, roadmap, flashcards, writingCourse, listeningCourse, listeningTimings, listenTrainer, flashDecks, lessonExamples, verbGym, examFeedback };
  const version = createHash('sha256').update(JSON.stringify(body)).digest('hex').slice(0, 12);
  return { version, ...body };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const content = await assembleContent();
  process.stdout.write(JSON.stringify(content));
}
