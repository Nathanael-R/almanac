// Unit tests for server security/routing, formula calculator, BM25 index, quiz parser, state sanitizer, and EPUB helpers.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { registerHooks } from 'node:module';

registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('/vendor/marked/')) return next(new URL(`../node_modules/marked/lib/${specifier.slice(15)}`, import.meta.url).href, context);
    if (specifier.startsWith('/') && context.parentURL?.includes('/app/')) return next(new URL(`../app${specifier}`, import.meta.url).href, context);
    return next(specifier, context);
  },
});

const { serve } = await import('../server.mjs');
const { Index, sanitizeState, zip, dayKey, bumpActivity, activityMap, activityStats } = await import('../app/util.js');
const { parseQuiz, stripTermsOutsideCode, setTermLinker } = await import('../app/render.js');
const { formula } = await import('../app/ui.js');
const { unzip, passagesFrom, parseRefs } = await import('../app/book.js');
const { parsePictures, checkPicture } = await import('../app/pictures.js');
const { PROVIDERS, getByok, setByok, clearByok } = await import('../app/byok.js');

function request(port, { path = '/', method = 'GET', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path, method, headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('error', reject);
    if (body) req.end(body); else req.end();
  });
}

test('server routes, security headers, and error handling', async () => {
  const srv = http.createServer((req, res) => serve(req, res).catch((e) => { if (!res.headersSent) res.writeHead(500); res.end(e.message); }));
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const { port } = srv.address();
  const prevKey = process.env.ANTHROPIC_API_KEY;
  delete process.env.ANTHROPIC_API_KEY;
  try {
    // Reject non-local Host
    assert.equal((await request(port, { path: '/api/manifest', headers: { host: 'evil.example:4321' } })).status, 403);
    // Reject path traversal
    assert.equal((await request(port, { path: '/content/..%2fserver.mjs' })).status, 403);
    assert.equal((await request(port, { path: '/..%2fpackage.json' })).status, 403);
    // Bad percent-encoding returns 400, not 500
    assert.equal((await request(port, { path: '/%ZZ' })).status, 400);
    // Tutor rejects GET, Origin: null, cross-origin, and non-JSON content-type with 403 (not 500)
    assert.equal((await request(port, { path: '/api/tutor', method: 'GET' })).status, 403);
    assert.equal((await request(port, { path: '/api/tutor', method: 'POST', headers: { origin: 'null', 'content-type': 'application/json' }, body: '{}' })).status, 403);
    assert.equal((await request(port, { path: '/api/tutor', method: 'POST', headers: { origin: 'http://evil.example', 'content-type': 'application/json' }, body: '{}' })).status, 403);
    assert.equal((await request(port, { path: '/api/tutor', method: 'POST', headers: { 'content-type': 'text/plain' }, body: '{}' })).status, 403);
    // Tutor handles multi-byte UTF-8 JSON body cleanly and returns setup error when no key is set
    const utf8Body = Buffer.from(JSON.stringify({ messages: [{ role: 'user', content: '€100 — résumé… “quote”' }] }), 'utf8');
    const tutorRes = await request(port, { path: '/api/tutor', method: 'POST', headers: { origin: `http://127.0.0.1:${port}`, 'content-type': 'application/json' }, body: utf8Body });
    assert.equal(tutorRes.status, 200);
    assert.deepEqual(JSON.parse(tutorRes.body.trim()), { error: 'setup' });
    // Manifest & project succeed concurrently
    const [mRes, pRes] = await Promise.all([request(port, { path: '/api/manifest' }), request(port, { path: '/api/project' })]);
    assert.equal(mRes.status, 200);
    assert.equal(pRes.status, 200);
    assert.ok(JSON.parse(mRes.body).builds.length >= 32);
    const proj = JSON.parse(pRes.body);
    assert.ok(proj.terms.length >= 240);
    const shown = proj.media['ai-app']?.image;
    assert.match(shown, /^\/content\/media\/ai-app\.svg\?v=[0-9a-f]{8}$/);
    assert.ok(JSON.parse(mRes.body).pictures.includes(shown), 'the offline copy includes the picture');
    const imgRes = await request(port, { path: shown });
    assert.equal(imgRes.status, 200);
    assert.equal(imgRes.headers['content-type'], 'image/svg+xml');
  } finally {
    if (prevKey !== undefined) process.env.ANTHROPIC_API_KEY = prevKey;
    srv.close();
  }
});

test('util Index handles empty/stopword docs without NaN and ranks matches', () => {
  const idx = new Index([{ text: '' }, { text: 'the and of' }]);
  assert.deepEqual(idx.search('embedding'), []);
  const idx2 = new Index([{ id: 1, text: 'vector embedding search' }, { id: 2, text: 'retry backoff jitter' }]);
  const hits = idx2.search('embedding');
  assert.equal(hits.length, 1);
  assert.equal(hits[0].doc.id, 1);
  assert.ok(Number.isFinite(hits[0].score) && hits[0].score > 0);
});

test('sanitizeState protects against null and malformed backup payloads', () => {
  const s1 = sanitizeState({ read: null, built: 'bad', snippets: 'nope', pins: [null, { text: 'ok' }], theme: 'evil' });
  assert.deepEqual(s1.read, {});
  assert.deepEqual(s1.built, {});
  assert.deepEqual(s1.snippets, []);
  assert.deepEqual(s1.pins, [{ text: 'ok' }]);
  assert.equal(s1.theme, undefined);
  const s2 = sanitizeState({ read: { rag: 123 }, theme: 'dark', lastStep: 'hello' });
  assert.equal(s2.read.rag, 123);
  assert.equal(s2.theme, 'dark');
  assert.equal(s2.lastStep, 'hello');
});

test('parseQuiz handles both plain options and inline > per-option feedback', () => {
  const qs = parseQuiz(`Q: Where does this rule belong?
- In the prompt > Often followed, sometimes ignored.
+ In a hook > Enforced in code.
> Prompts explain. Code enforces.`);
  assert.equal(qs.length, 1);
  assert.equal(qs[0].options[0].text, 'In the prompt');
  assert.equal(qs[0].options[0].reply, 'Often followed, sometimes ignored.');
  assert.equal(qs[0].options[0].right, false);
  assert.equal(qs[0].options[1].text, 'In a hook');
  assert.equal(qs[0].options[1].reply, 'Enforced in code.');
  assert.equal(qs[0].options[1].right, true);
  assert.equal(qs[0].why, 'Prompts explain. Code enforces.');
});

test('stripTermsOutsideCode expands prose terms without touching code blocks', () => {
  setTermLinker((s) => s, (s) => s.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, a, b) => b || a));
  const out = stripTermsOutsideCode('Use [[harness]] and `[[keep]]`.\n```python\nx = [["a"]]\n```\nAnd [[kv-cache|KV cache]].');
  assert.equal(out, 'Use harness and `[[keep]]`.\n```python\nx = [["a"]]\n```\nAnd KV cache.');
});

test('ui formula evaluates safely and rejects disallowed functions/vars', () => {
  assert.equal(formula('2 + 3 * 4')({}), 14);
  assert.equal(formula('+5 + -2')({}), 3);
  assert.equal(formula('2 ^ 3 ^ 2')({}), 512);
  assert.equal(formula('x > 10 ? max(x, 20) : round(x / 3, 2)')({ x: 15 }), 20);
  assert.equal(formula('x > 10 ? max(x, 20) : round(x / 3, 2)')({ x: 7 }), 2.33);
  assert.throws(() => formula('constructor(1)')({}));
  assert.throws(() => formula('toString')({}));
});

test('zip and book unzip round-trip and parseRefs/passagesFrom work', async () => {
  const blob = zip({ 'a.txt': 'hello world', 'sub/b.txt': 'café €' });
  const files = await unzip(await blob.arrayBuffer());
  assert.equal(await files.get('a.txt')(), 'hello world');
  assert.equal(await files.get('sub/b.txt')(), 'café €');
  assert.deepEqual(parseRefs('6:275-300; 10:463'), [{ ch: 6, from: 275, to: 300 }, { ch: 10, from: 463, to: 463 }]);
  const ps = passagesFrom([{ label: '1', text: 'One two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty.' }]);
  assert.equal(ps.length, 1);
});

test('checkPicture detects missing wire', () => {
  const pics = parsePictures(`# demo | Demo | Claim\na server 0,0 A\nb tool 1,0 B\na > b\n= Run\na>b :: ok`);
  assert.deepEqual(checkPicture(pics.get('demo')), []);
  const bad = parsePictures(`# demo | Demo | Claim\na server 0,0 A\nb tool 1,0 B\nc model 2,0 C\na > b\n= Run\nb>c :: missing wire`);
  assert.ok(checkPicture(bad.get('demo')).length > 0);
});

test('byok stores keys isolated from progress store and validates providers', () => {
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  try {
    assert.equal(getByok(), null);
    const saved = setByok({ provider: 'gemini', apiKey: '  AIzaTestKey123  ', model: '' });
    assert.deepEqual(saved, { provider: 'gemini', apiKey: 'AIzaTestKey123', model: PROVIDERS.gemini.defaultModel });
    assert.deepEqual(getByok(), saved);
    assert.equal(mem.has('almanac'), false);
    assert.equal(mem.has('fieldbook'), false);
    assert.equal(setByok({ provider: 'evil', apiKey: 'x', model: 'y' }), null);
    clearByok();
    assert.equal(getByok(), null);
  } finally {
    delete globalThis.localStorage;
  }
});

test('store keeps work from two tabs, reports failed saves and keeps places', async () => {
  const mem = new Map(); let full = false;
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => { if (full) throw new Error('QuotaExceededError'); mem.set(k, String(v)); },
    removeItem: (k) => mem.delete(k),
  };
  try {
    const a = (await import('../app/util.js?tab=a')).store, b = (await import('../app/util.js?tab=b')).store;
    a.save((s) => { s.notes.a = 'from a'; });
    b.save((s) => { s.notes.b = 'from b'; });
    assert.deepEqual(JSON.parse(mem.get('almanac')).notes, { a: 'from a', b: 'from b' });
    full = true;
    a.sync();
    a.save((s) => { s.drafts.x = 'kept in memory'; });
    assert.equal(a.failed, true);
    full = false;
    a.save(() => {});
    assert.equal(a.failed, false);
    assert.equal(JSON.parse(mem.get('almanac')).drafts.x, 'kept in memory');
    for (let i = 0; i < 100; i++) a.keepSpot(`#/c/${i}`, { i, text: 't', dy: 0 });
    assert.equal(Object.keys(a.get().spots).length, 80);
    b.save((s) => { s.notes.b = 'newer'; });
    a.replace({ read: {}, lastPage: '#/c/rag' });
    assert.deepEqual(JSON.parse(mem.get('almanac')).notes, {}); // a restored backup wins over what was there
    assert.equal(a.get().lastPage, '#/c/rag');
    assert.equal(sanitizeState({ lastPage: 'javascript:alert(1)' }).lastPage, undefined);
  } finally {
    delete globalThis.localStorage;
  }
});

test('activity tracker logs daily counts, backfills history without double counting, and computes streaks', () => {
  const now = new Date(2026, 11, 27, 15, 0, 0).getTime();
  const d0 = now;
  const d1 = new Date(2026, 11, 26, 12, 0, 0).getTime();
  const d2 = new Date(2026, 11, 25, 12, 0, 0).getTime();
  const d5 = new Date(2026, 11, 22, 12, 0, 0).getTime();
  const st = sanitizeState({
    built: { step1: { code: 'x', at: d5 }, step2: { code: 'y', at: d0 } },
    read: { rag: d5 },
    activity: {},
  });
  bumpActivity(st, 'lessons', 1, d0);
  bumpActivity(st, 'quizzes', 2, d0);
  bumpActivity(st, 'chapters', 1, d1);
  bumpActivity(st, 'cards', 1, d2);
  const map = activityMap(st);
  // Explicit d0 entry (3) should NOT double-count built.step2 on d0
  assert.equal(map.get(dayKey(d0)).total, 3);
  assert.equal(map.get(dayKey(d0)).lessons, 1);
  assert.equal(map.get(dayKey(d0)).quizzes, 2);
  // Historical d5 without explicit activity gets backfilled (built + read = 2)
  assert.equal(map.get(dayKey(d5)).total, 2);
  const stats = activityStats(map, now, 52);
  assert.equal(stats.today, 3);
  assert.equal(stats.currentStreak, 3);
  assert.equal(stats.longestStreak, 3);
  assert.equal(stats.activeDays, 4);
  assert.equal(stats.total, 7);
  assert.equal(stats.weeks.length, 52);
});
