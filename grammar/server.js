// Development server for the grammar platform. Serves src/ and builds
// content.json from content/ on every request, so edits show on reload.
// With --dist it serves the built dist/ folder instead (npm run preview).
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { promisify } from 'node:util';
import { gzip, constants } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { assembleContent, SAMPLE_AUDIO_URL, sampleAudioFile } from './scripts/assemble-content.js';
import { readTranslations } from './scripts/translation-files.js';
import { createListeningApi, isLocalListeningRequest, streamListeningAudio } from './listening-library.js';
import { readSeriesPack, seriesDirectory } from './scripts/series-pack.js';
import { validateExamArchive } from './scripts/validate-model-tests.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const srcRoot = path.join(root, 'src');
const defaultMediaRoots = [path.resolve(root, '../media-player/media'), path.resolve(root, '../media')];
const listeningAudioDir = path.join(root, 'listening-audio');
const gzipContent = promisify(gzip);
const localExamDir = path.resolve(root, '../private/telc-b2');
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8'
};

// Resolves a request path inside src/, or null when it leaves the folder.
export function safePath(base, requestPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(requestPath);
  } catch {
    return null;
  }
  if (decoded.includes('\0')) return null;
  const file = path.resolve(base, `.${path.posix.normalize(`/${decoded}`)}`);
  return file === base || file.startsWith(base + path.sep) ? file : null;
}

function acceptsGzip(header = '') {
  let wildcard = false;
  for (const coding of header.split(',')) {
    const [name, ...parameters] = coding.toLowerCase().split(';').map(part => part.trim());
    const weight = parameters.find(parameter => parameter.startsWith('q='));
    const quality = weight === undefined ? 1 : Number(weight.slice(2));
    const accepted = quality > 0 && quality <= 1;
    if (name === 'gzip') return accepted;
    if (name === '*') wildcard = accepted;
  }
  return wildcard;
}

export function createApp({ dist = false, listeningMediaRoots = defaultMediaRoots, seriesPackDirectory = seriesDirectory,
  examArchiveDirectory = localExamDir } = {}) {
  const localListening = createListeningApi(listeningMediaRoots);
  const base = dist ? path.join(root, 'dist') : srcRoot;
  const home = dist ? '/Deutsch-Grammatik-B1.html' : '/index.html';
  return createServer(async (req, res) => {
    const send = (status, body, type = 'text/plain; charset=utf-8', headers = {}) => {
      res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers });
      res.end(req.method === 'HEAD' ? undefined : body);
    };
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, 'Method not allowed');
      const { pathname } = new URL(req.url, 'http://localhost');
      if (await localListening(req, res, pathname)) return;
      const examAsset = /^\/exam-archive\/(?:(pages|official-pages)\/([1-9]\d{0,2})\.webp|index\/(b2\.[12])\.pdf|audio\/(hoeren-[123])\.mp3)$/.exec(pathname);
      if (examAsset) {
        if (!examArchiveDirectory || !isLocalListeningRequest(req)) return send(404, 'Not found');
        const [, folder, page, book, recording] = examAsset;
        const file = page ? path.join(examArchiveDirectory, folder, `${page}.webp`)
          : recording ? path.join(examArchiveDirectory, 'audio', `${recording}.mp3`)
            : path.join(examArchiveDirectory, `einfach-weiter-${book}-inhaltsverzeichnis.pdf`);
        const info = await stat(file).catch(() => null);
        if (!info?.isFile()) return send(404, 'Not found');
        if (recording) return await streamListeningAudio(req, res, file);
        const body = req.method === 'HEAD' ? undefined : await readFile(file);
        res.writeHead(200, {
          'Content-Type': page ? 'image/webp' : 'application/pdf',
          'Content-Length': info.size, 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff'
        });
        return res.end(body);
      }
      const series = /^\/listening-clips\/(serie-(?:simpsons|spongebob)-[a-z0-9-]+)\.mp3$/.exec(pathname);
      const recording = /^\/listening-audio\/([a-z][a-z0-9-]*)\.mp3$/.exec(pathname);
      if (series || recording) {
        if (series && !isLocalListeningRequest(req)) return send(403, 'Local listening library.');
        if (series && !seriesPackDirectory) return send(404, 'Not found');
        const file = pathname === '/' + SAMPLE_AUDIO_URL ? sampleAudioFile
          : path.join(series ? seriesPackDirectory : listeningAudioDir, `${(series ?? recording)[1]}.mp3`);
        const info = await stat(file).catch(() => null);
        if (!info?.isFile()) return send(404, 'Not found');
        return await streamListeningAudio(req, res, file);
      }
      if (!dist && pathname === '/translations.json') return send(200, JSON.stringify(await readTranslations()), types['.json']);
      if (!dist && pathname === '/content.json') {
        const local = isLocalListeningRequest(req);
        const [original, listeningSeries] = await Promise.all([
          assembleContent(), local ? readSeriesPack(seriesPackDirectory) : null
        ]);
        const listeningEpisodeLibrary = local && listeningMediaRoots.length > 0;
        const examArchiveAvailable = Boolean(local && examArchiveDirectory &&
          (await stat(path.join(examArchiveDirectory, 'pages', `${original.examArchive.sourcePages}.webp`)).catch(() => null))?.isFile());
        const examArchiveReviews = examArchiveAvailable
          ? await readFile(path.join(examArchiveDirectory, 'reviewed.json'), 'utf8').then(JSON.parse, error => {
            if (error.code !== 'ENOENT') throw error;
            return {};
          }) : {};
        if (Object.keys(examArchiveReviews).length) {
          const errors = validateExamArchive(original.examArchive, examArchiveReviews);
          if (errors.length) throw new Error(errors.join('\n'));
        }
        const bookIndexes = local && examArchiveDirectory ? (await Promise.all(['b2.1', 'b2.2'].map(async id => {
          const file = await stat(path.join(examArchiveDirectory, `einfach-weiter-${id}-inhaltsverzeichnis.pdf`)).catch(() => null);
          return file?.isFile() ? id.toUpperCase() : null;
        }))).filter(Boolean) : [];
        const content = Buffer.from(JSON.stringify({ ...original, ...(listeningSeries && { listeningSeries }),
          ...(examArchiveAvailable && { examArchiveAvailable, examArchiveReviews }),
          bookIndexes,
          ...(listeningEpisodeLibrary && { listeningEpisodeLibrary }) }));
        const compress = acceptsGzip(req.headers['accept-encoding']);
        const body = compress ? await gzipContent(content, { level: constants.Z_BEST_SPEED }) : content;
        return send(200, body, types['.json'], {
          'Vary': 'Accept-Encoding', 'Content-Length': body.length, ...(compress && { 'Content-Encoding': 'gzip' })
        });
      }
      const file = safePath(base, pathname === '/' ? home : pathname);
      const privatePreview = dist && file?.startsWith(path.join(base, 'mit-serien') + path.sep);
      if (privatePreview && !isLocalListeningRequest(req)) return send(403, 'Local listening library.');
      if (!file) return send(404, 'Not found');
      const info = await stat(file).catch(() => null);
      if (!info?.isFile()) return send(404, 'Not found');
      if (path.extname(file) === '.mp3') return await streamListeningAudio(req, res, file);
      return send(200, req.method === 'HEAD' ? '' : await readFile(file), types[path.extname(file)] || 'application/octet-stream');
    } catch (error) {
      console.error(error);
      return send(500, 'Server error');
    }
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dist = process.argv.includes('--dist');
  const port = Number(process.env.PORT || (dist ? 4181 : 4180));
  createApp({ dist }).listen(port, '127.0.0.1', () => console.log(`Grammatikinseln${dist ? ' (dist)' : ''}: http://127.0.0.1:${port}`));
}
