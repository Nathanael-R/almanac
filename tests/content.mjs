// Runs every runnable snippet and every exercise in the same Python the browser uses. Sharded: node tests/content.mjs 1/3
import fs from 'node:fs';
import { loadPyodide } from 'pyodide';
import { manifest, project, parseFrontMatter } from '../server.mjs';
import { termLinks } from '../app/steps.js';

const [shard, of] = (process.argv[2] || '1/1').split('/').map(Number);
const m = await manifest(), P = await project();
const slugs = new Set(m.chapters.map((c) => c.slug));
const terms = new Set(P.terms.map((t) => t.slug));
const NOTES = new Set(['production', 'pitfall', 'contexttrace', 'idea', 'tip', 'dated']);
const labs = new Set([...fs.readFileSync('app/labs.js', 'utf8').matchAll(/^  (?:'([\w-]+)'|(\w+)): (?:lab\(|\{ title)/gm)].map((x) => x[1] || x[2]));
const bad = [];
let runs = 0, exercises = 0, quizzes = 0;
let out = [];
const py = await loadPyodide({ stdout: (t) => out.push(t), stderr: (t) => out.push(t) });
const exec = async (code) => { if (/^import numpy/m.test(code)) await py.loadPackage('numpy', { messageCallback: () => {} }); const globals = py.toPy({ __name__: '__main__' }); await py.runPythonAsync(code, { globals }); return globals; };
const pages = [...m.chapters, ...m.projects].filter((_, i) => i % of === shard - 1);

for (const p of pages) {
  const { meta, body } = parseFrontMatter(fs.readFileSync(`.${p.url}`, 'utf8'));
  const fail = (what) => bad.push(`${p.slug}: ${what}`);
  for (const k of p.url.includes('/chapters/') ? ['title', 'part', 'minutes', 'summary', 'book', 'terms'] : ['title', 'level', 'time', 'summary', 'needs', 'book']) if (!meta[k]) fail(`missing ${k}`);
  for (const n of (meta.needs || '').split(',').map((s) => s.trim()).filter(Boolean)) if (!slugs.has(n)) fail(`needs unknown chapter ${n}`);
  if ((body.match(/^```/gm) || []).length % 2) fail('unbalanced code fence');
  const prose = body.replace(/^```[\s\S]*?^```$/gm, '').replace(/`[^`\n]+`/g, '');
  for (const t of termLinks(prose)) if (!terms.has(t)) fail(`unknown term [[${t}]]`);
  for (const [, info, text] of body.matchAll(/^```([^\n]*)\n([\s\S]*?)^```$/gm)) {
    const [kind, second, ...rest] = info.split(' ');
    if (kind === 'lab' && !labs.has(second)) fail(`unknown lab ${second}`);
    if (kind === 'note' && !NOTES.has(second)) fail(`unknown note kind ${second}`);
    if (kind === 'python' && second === 'run') {
      runs++; out = [];
      try { await exec(text); if (!out.length) fail(`"${rest.join(' ')}" printed nothing`); if (process.env.SHOW) console.log(`--- ${p.slug}: ${rest.join(' ')}\n${out.join('\n')}`); } catch (e) { fail(`"${rest.join(' ')}" ${String(e.message).trim().split('\n').pop()}`); }
    }
    if (kind === 'quiz') for (const q of text.trim().split(/\n\s*\n/)) {
      quizzes++;
      const opts = q.split('\n').filter((l) => /^[-+] /.test(l));
      if (!/^Q: /.test(q) || (q.match(/^\+ /gm) || []).length !== 1 || !/^> /m.test(q) || opts.length < 2 || opts.some((l) => !l.slice(2).split(' > ')[0].trim())) fail(`quiz: ${q.slice(0, 60)}`);
    }
    if (kind === 'exercise') {
      exercises++;
      const part = Object.fromEntries(text.split(/^=== /m).slice(1).map((s) => { const i = s.indexOf('\n'); return [s.slice(0, i).trim(), s.slice(i + 1)]; }));
      const checks = part.check.split('\n').filter(Boolean).map((l) => l.split(' :: '));
      const score = async (code) => { const g = await exec(code); return checks.map(([label, expr]) => { try { return [label, Boolean(py.runPython(`bool(${expr})`, { globals: g }))]; } catch (e) { return [label, false, String(e.message).trim().split('\n').pop()]; } }); };
      try { for (const r of await score(part.solution)) if (!r[1]) fail(`exercise solution fails "${r[0]}" ${r[2] || ''}`); } catch (e) { fail(`solution crashed: ${String(e.message).trim().split('\n').pop()}`); }
      try { if ((await score(part.starter)).every((r) => r[1])) fail('exercise starter already passes'); } catch { /* a starter may fail to run */ }
    }
  }
}
if (shard === 1) {
  const sw = fs.readFileSync('app/sw.js', 'utf8'), css = fs.readFileSync('app/style.css', 'utf8');
  for (const f of fs.readdirSync('app').filter((x) => x !== 'sw.js' && x !== 'index.html')) if (!sw.includes(`'/${f}'`)) bad.push(`sw.js missing app/${f}`);
  for (const [, u] of css.matchAll(/url\((\/vendor\/[^)]+)\)/g)) if (!sw.includes(u)) bad.push(`sw.js missing ${u}`);
}
console.log(`${pages.length} pages, ${runs} snippets, ${exercises} exercises, ${quizzes} questions: ${bad.length ? `${bad.length} problems` : 'all good'}`);
bad.forEach((b) => console.log(' -', b));
process.exit(bad.length ? 1 : 0);
