// Reads the Arabic translations of all selectable German texts and words.
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { contentDir } from './assemble-content.js';

export const translationDir = path.join(contentDir, 'translations');

export async function readTranslations(dir = translationDir) {
  const data = { texts: {}, words: {} };
  for (const name of (await readdir(dir)).filter(file => /^(?:texts|words)-\d+\.json$/.test(file)).sort()) {
    Object.assign(data[name.split('-')[0]], JSON.parse(await readFile(path.join(dir, name), 'utf8')));
  }
  return data;
}
