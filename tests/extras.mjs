// Drawings, explainers, places and answers from the book:  node tests/extras.mjs        Watching:  node tests/extras.mjs watch 1/3
import { registerHooks } from 'node:module';
import { parseBookMap, parseTeasers, parseLinks, parseRoadmap, parseStep } from '../app/steps.js';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { manifest, project } from '../server.mjs';
import { answer } from '../app/answer.js';
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('/') && context.parentURL?.includes('/app/')) return next(new URL(`../app${specifier}`, import.meta.url).href, context);
    return next(specifier, context);
  },
});
const { parsePictures, checkPicture } = await import('../app/pictures.js');
const P = await project(), m = await manifest(), bad = [];
if (process.argv[2] === 'watch') {
  const [i, of] = (process.argv[3] || '1/1').split('/').map(Number), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'watch-')), f = path.join(dir, 'jobs.json');
  const jobs = m.steps.filter((_, k) => k % of === i - 1).map((s) => { const p = P.projects[s.project], b = parseStep(fs.readFileSync(`.${s.url}`, 'utf8').replaceAll('\r', '').replace(/^---\n[\s\S]*?\n---\n/, '')).find((x) => x.kind === 'build'); return { slug: `${s.project}/${s.slug}`, file: s.file, files: { ...p.lib, ...p.solutions, 'view.py': P.lib['view.py'] }, starter: b.starter, solution: b.solution, helpers: b.helpers || '', checks: b.checks.map((c) => c.expr) }; });
  fs.writeFileSync(f, JSON.stringify(jobs));
  try { console.log(execFileSync(process.platform === 'win32' ? 'py' : 'python3', ['-B', 'tests/watch.py', f], { encoding: 'utf8', env: { ...process.env, PYTHONUTF8: '1', PYTHONDONTWRITEBYTECODE: '1' } })); } catch (e) { console.log((e.stdout + e.stderr).slice(-1500)); process.exit(1); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  process.exit(0);
}
const parsedPics = parsePictures(P.pictures);
for (const [slug, pic] of parsedPics) for (const err of checkPicture(pic)) bad.push(`picture ${slug}: ${err}`);
const drawn = new Set(parsedPics.keys()), src = fs.readFileSync('app/explain.js', 'utf8'), labs = fs.readFileSync('app/labs.js', 'utf8');
const lab = new Set([...labs.slice(labs.indexOf('export const labs')).matchAll(/^  (?:'([\w-]+)'|(\w+)): (?:lab\(|\{ title)/gm)].map((x) => x[1] || x[2])), ex = new Set([...src.slice(src.indexOf('export const explainers')).matchAll(/^  (?:'([\w-]+)'|(\w+)): live\(/gm)].map((x) => x[1] || x[2]));
for (const n of ex) if (lab.has(n)) bad.push(`explainer/lab name collision: ${n}`);
const known = (n) => drawn.has(n) || ex.has(n) || lab.has(n), used = new Set(), places = { project: {}, step: {}, term: {}, chapter: {} };
const terms = new Map(P.terms.map((t) => [t.slug, { ...t, steps: t.steps || [] }]));
for (const l of P.places.split(/\r?\n/).filter((x) => x && x[0] !== '#')) {
  const x = l.match(/^(\w+)(?: (.*?))?: (.+)$/); if (!x) { bad.push(`cannot read: ${l}`); continue; }
  const [, kind, slug, names] = x; for (const n of names.split(' ')) { used.add(n); if (!known(n)) bad.push(`${l}: no drawing ${n}`); }
  if (kind === 'home') continue; places[kind][slug] = names.split(' ');
  if (kind === 'project' && !m.builds.some((b) => b.slug === slug)) bad.push(`no project ${slug}`);
  if (kind === 'step' && !m.steps.some((b) => b.slug === slug)) bad.push(`no step ${slug}`);
  if (kind === 'term' && !terms.has(slug)) bad.push(`no term ${slug}`);
  if (kind === 'chapter') { const [c, head] = slug.split('#'), t = m.chapters.find((y) => y.slug === c); if (!t || !fs.readFileSync(`.${t.url}`, 'utf8').includes(`## ${head}`)) bad.push(`no section ${slug}`); }
}
// Puzzles, outside links and the roadmap point at things that exist.
const teasers = parseTeasers(P.teasers), links = parseLinks(P.links), road = parseRoadmap(P.roadmap), has = { b: new Set(m.builds.map((x) => x.slug)), s: new Set(m.steps.map((x) => x.slug)), c: new Set(m.chapters.map((x) => x.slug)), t: terms };
for (const [k, t] of Object.entries(teasers)) if (!has.s.has(k) || !t.q || t.options.length !== 3 || t.options.filter((o) => o.right).length !== 1 || t.options.some((o) => !o.reply)) bad.push(`teaser ${k}`);
for (const l of links) if (!has[l.kind === 'project' ? 'b' : 'c'].has(l.slug) || !['read', 'watch', 'practise'].includes(l.how) || !/^https:\/\/\S+$/.test(l.url) || !l.why || l.steps.some((s) => m.steps.find((x) => x.slug === s)?.project !== l.slug)) bad.push(`link ${l.title}: ${l.steps}`);
for (const b of m.builds) if (!links.some((l) => l.slug === b.slug)) bad.push(`no link for ${b.slug}`);
for (const g of road) for (const t of g.topics) for (const r of t.refs) if (!has[r.kind].has(r.slug) || (r.head && !fs.readFileSync(`.${m.chapters.find((c) => c.slug === r.slug).url}`, 'utf8').includes(`\n## ${r.head}\n`))) bad.push(`roadmap ${t.name}: ${r.slug}#${r.head}`);
const quiet = m.steps.filter((s) => !teasers[s.slug] && !/^```(predict|work)/m.test(fs.readFileSync(`.${s.url}`, 'utf8')));
console.log(`${Object.keys(teasers).length} teasers, ${links.length} links, ${road.flatMap((g) => g.topics).length} roadmap topics. Lessons without any question: ${quiet.map((s) => s.slug).join(', ') || 'none'}`);
// The map between lessons and the book.
const map = parseBookMap(P.bookMap), rows = P.bookMap.split(/\r?\n/).filter((l) => /^[a-z0-9-]+: /.test(l)).length, joined = Object.keys(map.steps).length + Object.keys(map.terms).length;
if (rows !== joined) bad.push(`book map: ${rows} lines, ${joined} read`);
for (const s of Object.keys(map.steps)) { if (!m.steps.some((b) => b.slug === s)) bad.push(`book map: no step ${s}`); if (!map.steps[s].why) bad.push(`book map: ${s} has no reason`); }
for (const s of Object.keys(map.terms)) if (!terms.has(s)) bad.push(`book map: no term ${s}`);
for (const b of m.builds) if (!places.project[b.slug]) bad.push(`project ${b.slug} has no drawing`);
for (const n of [...drawn, ...ex]) if (!used.has(n)) bad.push(`never shown: ${n}`);
// Every term must give a useful answer, and so must every kind of question.
const findTerms = (q) => { const t = ` ${q.toLowerCase()} `; return { found: [...terms.values()].filter((x) => [x.name, ...(x.also || [])].some((n) => t.includes(n.toLowerCase()))).map((x) => x.slug) }; };
const go = (q, page) => answer(q, { findTerms, terms, places, page, search: () => [{ kind: 'c', slug: 'rag', title: 'x', text: 'y' }], seed: 3 }), kinds = (a) => a.map((x) => x.is);
for (const t of terms.values()) { const a = go(`What is ${t.name}?`); if (!kinds(a).includes('text')) bad.push(`no answer for ${t.slug}`); for (const x of a.filter((y) => y.is === 'picture')) if (!known(x.name)) bad.push(`answer: ${x.name}`); for (const x of go(`Quiz me on ${t.name}`).filter((y) => y.is === 'quiz')) if (x.options.filter((o) => o.right).length !== 1 || x.options.length < 2) bad.push(`quiz ${t.slug}`); }
const want = (q, k, page) => { if (!kinds(go(q, page)).includes(k)) bad.push(`"${q}" gives ${kinds(go(q, page))}, not ${k}`); };
want('RAG or fine-tuning?', 'compare'); want('What is the difference between liveness check and readiness check?', 'compare'); want('What will this cost?', 'picture'); want('Quiz me', 'quiz'); want('blah', 'links');
const live = { live: { last: { ok: false, text: "Traceback\nNameError: name 'x' is not defined", results: [] }, code: '', checks: [] }, terms: [], pictures: ['merges'] };
want('I am stuck, look at my code', 'action', live); want('Explain this page in a picture', 'picture', live);
console.log(`${drawn.size} drawings, ${ex.size} explainers, ${lab.size} labs, ${Object.values(places).reduce((n, x) => n + Object.keys(x).length, 0)} places`); console.log(bad.length ? bad.map((b) => ` - ${b}`).join('\n') : 'all good'); process.exit(bad.length ? 1 : 0);
