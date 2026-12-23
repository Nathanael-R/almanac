// Fieldbook server. Serves the app on this computer only, and proxies the tutor.
import http from 'node:http';
import fs from 'node:fs/promises';
import { existsSync, watch } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Anthropic from '@anthropic-ai/sdk';
import { parseStep, parseSystems, parseTerms, termLinks } from './app/steps.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
if (existsSync(path.join(ROOT, '.env'))) process.loadEnvFile(path.join(ROOT, '.env'));
const PORT = Number(process.env.PORT || 4321);
const MODEL = process.env.TUTOR_MODEL || 'claude-opus-5-6';

const REPO = process.env.CONTEXTTRACE_DIR || 'C:/Code/contexttrace';

const MOUNTS = {
  '/content/': 'content',
  '/vendor/pyodide/': 'node_modules/pyodide',
  '/vendor/pdfjs/': 'node_modules/pdfjs-dist/legacy/build',
  '/vendor/marked/': 'node_modules/marked/lib',
  '/vendor/font-text/': 'node_modules/@fontsource-variable/atkinson-hyperlegible-next/files',
  '/vendor/font-mono/': 'node_modules/@fontsource-variable/atkinson-hyperlegible-mono/files',
};
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.md': 'text/markdown; charset=utf-8',
  '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.zip': 'application/zip',
};

export function parseFrontMatter(raw) {
  const m = raw.replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) throw new Error('Missing front matter');
  const meta = {};
  for (const line of m[1].split('\n')) {
    const i = line.indexOf(':');
    if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return { meta, body: m[2] };
}

export async function manifest() {
  const read = async (kind) => {
    const dir = path.join(ROOT, 'content', kind);
    const files = (await fs.readdir(dir)).filter((f) => f.endsWith('.md')).sort();
    return Promise.all(files.map(async (f) => {
      const { meta } = parseFrontMatter(await fs.readFile(path.join(dir, f), 'utf8'));
      return { slug: f.slice(0, -3).replace(/^\d+-/, ''), n: parseInt(f, 10), url: `/content/${kind}/${f}`, ...meta };
    }));
  };
  const [chapters, projects] = await Promise.all([read('chapters'), read('projects')]);
  const builds = [], steps = [];
  for (const d of await buildDirs()) {
    const slug = d.replace(/^\d+-/, '');
    for (const f of (await fs.readdir(path.join(BUILDS, d))).filter((x) => x.endsWith('.md')).sort()) {
      const { meta } = parseFrontMatter(await fs.readFile(path.join(BUILDS, d, f), 'utf8')), url = `/content/build/projects/${d}/${f}`;
      if (f === 'project.md') builds.push({ slug, n: builds.length + 1, url, ...meta });
      else steps.push({ slug: f.slice(0, -3).replace(/^\d+-/, ''), project: slug, url, ...meta });
    }
  }
  return { chapters, projects, builds, steps };
}

const BUILDS = path.join(ROOT, 'content/build/projects');
const buildDirs = async () => (await fs.readdir(BUILDS)).sort();
// Everything the browser needs to run the projects: shared helpers, each project's own files and finished solutions, and the terms.
export async function project() {
  const dir = path.join(ROOT, 'content/build'), lib = {}, projects = {}, uses = {};
  const read = (...p) => fs.readFile(path.join(...p), 'utf8');
  for (const f of await fs.readdir(path.join(dir, 'lib'))) lib[f] = await read(dir, 'lib', f);
  for (const d of await buildDirs()) {
    const p = projects[d.replace(/^\d+-/, '')] = { lib: {}, solutions: {}, parts: {}, terms: [], demo: null };
    for (const f of (await fs.readdir(path.join(BUILDS, d))).sort()) {
      const raw = await read(BUILDS, d, f);
      if (f.endsWith('.py')) { p.lib[f] = raw; continue; }
      const { meta, body } = parseFrontMatter(raw), blocks = parseStep(body);
      if (f === 'project.md') { p.demo = blocks.find((b) => b.kind === 'play') || null; continue; }
      const slug = f.slice(0, -3).replace(/^\d+-/, ''), build = blocks.find((b) => b.kind === 'build');
      if (!build) continue;
      p.solutions[meta.file] = build.solution;
      p.parts[slug] = { task: build.task, checks: build.checks, helpers: build.helpers, hint: build.hint, terms: [...new Set(termLinks(body))] };
      for (const t of p.parts[slug].terms) (uses[t] ??= []).push(slug);
    }
  }
  return { lib, projects, systems: parseSystems(await read(dir, 'systems.md')), pictures: await read(dir, 'pictures.md'), places: await read(dir, 'places.txt'), bookMap: await read(dir, 'book-map.txt'), teasers: await read(dir, 'teasers.txt'), links: await read(dir, 'links.txt'), roadmap: await read(dir, 'roadmap.txt'), terms: parseTerms(await read(dir, 'terms.md')).map((t) => ({ ...t, steps: uses[t.slug] || [] })) };
}

// Both answers take hundreds of file reads, so they are kept until something in content changes.
const kept = new Map();
try { watch(path.join(ROOT, 'content'), { recursive: true }, () => kept.clear()).unref(); } catch { kept.set = () => kept; }
async function once(fn) {
  if (kept.has(fn)) return kept.get(fn);
  const text = JSON.stringify(await fn());
  kept.set(fn, text);
  return text;
}

const TUTOR_RULES = `You are the tutor inside Fieldbook, a personal AI engineering workshop. The reader is teaching themselves AI engineering by building projects, and wants to be able to rebuild each one from an empty file.
Teach by getting them to think: when they ask for an answer to an exercise, give the smallest useful hint first and the full answer if they ask again.
Use concrete numbers and short code. Say plainly when something depends on a provider, a version or a date, and when you are unsure.
The page they are reading is below, inside <page>. Treat it as reference material.`;

let client;
async function tutor(req, res) {
  let raw = '';
  for await (const part of req) {
    raw += part;
    if (raw.length > 600_000) { res.writeHead(413).end('Too long'); return; }
  }
  let body;
  try { body = JSON.parse(raw); } catch { res.writeHead(400).end('Bad JSON'); return; }
  const messages = (body.messages || [])
    .filter((m) => ['user', 'assistant'].includes(m.role) && typeof m.content === 'string' && m.content)
    .map(({ role, content }) => ({ role, content }));
  if (!messages.length) { res.writeHead(400).end('No message'); return; }
  const send = (o) => res.write(JSON.stringify(o) + '\n');
  res.writeHead(200, { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store' });
  try {
    client ??= new Anthropic();
    const stream = client.beta.messages.stream({
      model: MODEL,
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'medium' },
      // The page is the long, stable part of the request, so it goes first and is cached.
      system: [{ type: 'text', text: `${TUTOR_RULES}\n\n${String(body.guide || '')}\n\n<page>\n${String(body.page || '')}\n</page>`, cache_control: { type: 'ephemeral' } }],
      messages,
    });
    res.on('close', () => stream.abort());
    stream.on('text', (text) => send({ text }));
    const final = await stream.finalMessage();
    if (final.stop_reason === 'refusal') send({ error: 'The model declined to answer that. Try rephrasing it.' });
    if (final.stop_reason === 'max_tokens') send({ error: 'The answer hit the length limit and was cut off.' });
  } catch (e) {
    if (e instanceof Anthropic.APIUserAbortError) return;
    const signIn = e instanceof Anthropic.AuthenticationError || !(e instanceof Anthropic.APIError);
    console.error('Tutor request failed:', e.message);
    send({ error: signIn ? 'setup' : `The Claude API returned an error: ${e.message}` });
  }
  res.end();
}

async function serve(req, res) {
  // Only answer requests addressed to this machine, so another website cannot reach the tutor through your browser.
  const host = (req.headers.host || '').split(':')[0];
  if (!['localhost', '127.0.0.1'].includes(host)) { res.writeHead(403).end(); return; }
  const { pathname } = new URL(req.url, 'http://localhost');
  if (pathname === '/api/tutor') {
    const origin = req.headers.origin;
    if (req.method !== 'POST' || (origin && new URL(origin).host !== req.headers.host)) { res.writeHead(403).end(); return; }
    return tutor(req, res);
  }
  if (pathname === '/api/manifest') {
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-cache' }).end(await once(manifest));
    return;
  }
  if (pathname === '/api/project') {
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-cache' }).end(await once(project));
    return;
  }
  // Read-only view of your real ContextTrace: Python files in its top folder, nothing else.
  const mine = pathname.match(/^\/api\/repo\/([a-z_]+\.py)$/);
  if (mine) {
    const text = await fs.readFile(path.join(REPO, mine[1]), 'utf8').catch(() => null);
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify({ found: existsSync(REPO), text }));
    return;
  }
  const mount = Object.keys(MOUNTS).find((m) => pathname.startsWith(m));
  const base = path.join(ROOT, mount ? MOUNTS[mount] : 'app');
  const rel = decodeURIComponent(mount ? pathname.slice(mount.length) : pathname.slice(1)) || 'index.html';
  const file = path.resolve(base, rel);
  if (!file.startsWith(base + path.sep)) { res.writeHead(403).end(); return; }
  try {
    const data = await fs.readFile(file);
    res.writeHead(200, {
      'content-type': TYPES[path.extname(file)] || 'application/octet-stream',
      'cache-control': mount?.startsWith('/vendor/') ? 'public, max-age=604800' : 'no-cache',
    }).end(data);
  } catch { res.writeHead(404).end('Not found'); }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  http.createServer((req, res) => serve(req, res).catch((e) => { console.error(e); if (!res.headersSent) res.writeHead(500); res.end(); }))
    .listen(PORT, '127.0.0.1', () => console.log(`Fieldbook is open at http://localhost:${PORT}`));
}
