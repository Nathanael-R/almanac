// Build a static deployable bundle in ./dist for Vercel (or any static CDN).
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { manifest, project } from './server.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(ROOT, 'dist');

async function copyDir(src, dst, filter = () => true) {
  await fs.mkdir(dst, { recursive: true });
  for (const entry of await fs.readdir(src, { withFileTypes: true })) {
    const from = path.join(src, entry.name);
    const to = path.join(dst, entry.name);
    if (!filter(from, entry)) continue;
    if (entry.isDirectory()) await copyDir(from, to, filter);
    else await fs.copyFile(from, to);
  }
}

async function copyFiles(srcDir, dstDir, names) {
  await fs.mkdir(dstDir, { recursive: true });
  for (const name of names) {
    const from = path.join(srcDir, name);
    if (!existsSync(from)) throw new Error(`Missing vendor asset: ${from}`);
    await fs.copyFile(from, path.join(dstDir, name));
  }
}

async function dirStats(dir) {
  let files = 0, bytes = 0;
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) { const s = await dirStats(full); files += s.files; bytes += s.bytes; }
    else { files++; bytes += (await fs.stat(full)).size; }
  }
  return { files, bytes };
}

await fs.rm(DIST, { recursive: true, force: true });
await fs.mkdir(DIST, { recursive: true });

// 1. App shell (HTML, JS, CSS, manifest, icons, service worker)
await copyDir(path.join(ROOT, 'app'), DIST);

// 2. Learning content & optimized media (skip raw scratch scripts/video prompts if any)
await copyDir(path.join(ROOT, 'content'), path.join(DIST, 'content'), (_p, e) => !e.name.startsWith('.') && e.name !== 'VIDEO_PROMPTS.md');

// 3. Minimal vendor runtime assets (no source maps or unused builds)
await copyDir(
  path.join(ROOT, 'node_modules/pyodide'),
  path.join(DIST, 'vendor/pyodide'),
  (_p, e) => !e.name.endsWith('.map') && !e.name.endsWith('.d.ts') && !e.name.endsWith('.md') && e.name !== 'pyodide.js' && e.name !== 'pyodide.asm.js',
);
await copyFiles(
  path.join(ROOT, 'node_modules/pdfjs-dist/legacy/build'),
  path.join(DIST, 'vendor/pdfjs'),
  ['pdf.min.mjs', 'pdf.worker.min.mjs'],
);
await copyFiles(
  path.join(ROOT, 'node_modules/marked/lib'),
  path.join(DIST, 'vendor/marked'),
  ['marked.esm.js'],
);
await copyDir(
  path.join(ROOT, 'node_modules/@fontsource-variable/atkinson-hyperlegible-next/files'),
  path.join(DIST, 'vendor/font-text'),
  (_p, e) => e.name.endsWith('.woff2'),
);
await copyDir(
  path.join(ROOT, 'node_modules/@fontsource-variable/atkinson-hyperlegible-mono/files'),
  path.join(DIST, 'vendor/font-mono'),
  (_p, e) => e.name.endsWith('.woff2'),
);

// 4. Pre-built static JSON payloads matching /api/manifest and /api/project
const apiDir = path.join(DIST, 'api');
await fs.mkdir(apiDir, { recursive: true });
const [m, p] = await Promise.all([manifest(), project()]);
await fs.writeFile(path.join(apiDir, 'manifest'), JSON.stringify(m));
await fs.writeFile(path.join(apiDir, 'project'), JSON.stringify(p));

const { files, bytes } = await dirStats(DIST);
console.log(`Built Fieldbook static site -> dist/ (${files} files, ${(bytes / 1024 / 1024).toFixed(2)} MB)`);
