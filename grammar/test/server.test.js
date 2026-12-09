import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { safePath, createApp } from '../server.js';
import { SAMPLE_AUDIO_URL, sampleAudioFile } from '../scripts/assemble-content.js';

test('the dev server never leaves its folder', () => {
  const base = path.resolve('src');
  assert.equal(safePath(base, '/js/main.js'), path.join(base, 'js', 'main.js'));
  assert.equal(safePath(base, '/../package.json'), path.join(base, 'package.json'));
  assert.equal(safePath(base, '/%2e%2e/%2e%2e/secret'), path.join(base, 'secret'));
  assert.equal(safePath(base, '/a%00b'), null);
  assert.equal(safePath(base, '/%E0%A4%A'), null);
});

test('the dev server serves the page and the assembled content', async () => {
  const server = createApp().listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const { port } = server.address();
  try {
    const page = await fetch(`http://127.0.0.1:${port}/`);
    assert.equal(page.status, 200);
    const markup = await page.text();
    assert.match(markup, /<script type="module" src="js\/main.js">/);
    assert.match(markup, /rel="preload" href="content\.json" as="fetch" crossorigin/);
    const contentURL = `http://127.0.0.1:${port}/content.json`;
    const [identity, compressed, head] = await Promise.all([
      fetch(contentURL, { headers: { 'Accept-Encoding': 'gzip;q=0, *;q=1' } }),
      fetch(contentURL, { headers: { 'Accept-Encoding': 'gzip' } }),
      fetch(contentURL, { method: 'HEAD', headers: { 'Accept-Encoding': 'gzip' } })
    ]);
    assert.equal(identity.headers.get('content-encoding'), null);
    assert.equal(compressed.headers.get('content-encoding'), 'gzip');
    assert.equal(compressed.headers.get('vary'), 'Accept-Encoding');
    assert.equal(head.headers.get('content-length'), compressed.headers.get('content-length'));
    assert.equal(await head.text(), '');
    assert.ok(Number(compressed.headers.get('content-length')) < Number(identity.headers.get('content-length')));
    const content = await compressed.json();
    assert.deepEqual(content, await identity.json());
    assert.equal(content.lessons.length, 75);
    assert.equal(content.examArchive.sourcePages, 609);
    assert.equal(content.learning.examSample.listening.audio, SAMPLE_AUDIO_URL);
    const media = await fetch(`http://127.0.0.1:${port}/${SAMPLE_AUDIO_URL}`, {
      headers: { Range: 'bytes=0-63', 'Accept-Encoding': 'gzip' }
    });
    const recording = await readFile(sampleAudioFile);
    assert.equal(media.status, 206);
    assert.equal(media.headers.get('content-type'), 'audio/mpeg');
    assert.equal(media.headers.get('content-range'), `bytes 0-63/${recording.length}`);
    assert.equal(media.headers.get('content-encoding'), null);
    assert.deepEqual(Buffer.from(await media.arrayBuffer()), recording.subarray(0, 64));
    assert.equal((await fetch(`http://127.0.0.1:${port}/nope.js`)).status, 404);
    assert.equal((await fetch(`http://127.0.0.1:${port}/`, { method: 'POST' })).status, 405);
  } finally {
    server.close();
  }
});
