// Runs the build the way the page does: every demo at every setting, every solution, and the whole system.
import fs from 'node:fs';
import { loadPyodide } from 'pyodide';
import { manifest, project, parseFrontMatter } from '../server.mjs';
import { parseStep, refs, signatures, termLinks } from '../app/steps.js';

// Sharded: node tests/build.mjs 1/3
const [shard, of] = (process.argv[2] || '1/1').split('/').map(Number);
const m = await manifest(), P = await project(), bad = [], terms = new Set(P.terms.map((t) => t.slug));
const heads = Object.fromEntries(m.chapters.map((c) => [c.slug, [...fs.readFileSync(`.${c.url}`, 'utf8').matchAll(/^## (.*)$/gm)].map((x) => x[1].trim())]));
const py = await loadPyodide({ stdout: () => {} });
py.FS.mkdirTree('/project'); py.runPython('import sys, importlib\nsys.dont_write_bytecode = True\nsys.path.insert(0, "/project")');
const last = (e) => String(e.message || e).trim().split('\n').pop();
function run(code, files, { checks, helpers } = {}) {
  const stale = py.FS.readdir('/project').filter((f) => f !== '.' && f !== '..');
  for (const f of stale) { try { py.FS.unlink(`/project/${f}`); } catch { /* ignore */ } }
  const drop = new Set(stale.map((f) => f.replace(/\.py$/, '')));
  for (const [n, t] of Object.entries(files)) { py.FS.writeFile(`/project/${n}`, t); drop.add(n.replace(/\.py$/, '')); }
  if (drop.size) py.runPython(`for _n in ${JSON.stringify([...drop])}: sys.modules.pop(_n, None)\nimportlib.invalidate_caches()`);
  const g = py.toPy({ __name__: '__main__' });
  py.runPython(code, { globals: g });
  if (helpers) py.runPython(helpers, { globals: g });
  return (checks || []).map((c) => { try { return [c.label, py.runPython(`bool(${c.expr})`, { globals: g })]; } catch (e) { return [c.label, false, last(e)]; } });
}
const filesOf = (p) => ({ ...P.lib, ...P.projects[p].lib, ...P.projects[p].solutions });
const ONLY = process.env.ONLY?.split(',');
let demos = 0, checks = 0;
const used = new Set(), seen = new Set();
function demo(p, fail, who, files, sets) {
  for (const v of sets) {
    demos++;
    try {
      run(`import json as _j\nglobals().update(_j.loads(${JSON.stringify(JSON.stringify(v))}))\n${p.code}`, files);
      const out = JSON.parse(py.runPython('import view\nview._take()'));
      if (!out.length) fail(`"${p.title}" shows nothing at ${JSON.stringify(v)}`);
      if (process.env.SHOW && v === sets[0]) console.log(`--- ${p.title} (${who})\n${out.map((o) => JSON.stringify(o).slice(0, 420)).join('\n')}`);
    } catch (e) { if (who === 'solution') fail(`"${p.title}" at ${JSON.stringify(v)}: ${last(e)}`); else if (process.env.SHOW) console.log(`--- ${p.title} (starter) stops: ${last(e)}`); py.runPython('import view\nview._take()'); }
  }
}
const settings = (p) => { const base = Object.fromEntries(p.controls.map((c) => [c.name, c.value])); return [base, ...p.controls.flatMap((c) => (c.type === 'range' ? [c.min, c.max] : c.type === 'select' ? c.list : c.type === 'pick' ? c.opts.map((o) => o[0]) : c.type === 'check' ? [!c.value] : ['', 'zzz ¿?']).map((v) => ({ ...base, [c.name]: v })))]; };
for (const s of m.steps.filter((x) => !ONLY || ONLY.includes(x.project)).filter((_, i) => i % of === shard - 1)) {
  const all = filesOf(s.project);
  const fail = (w) => bad.push(`${s.project}/${s.slug}: ${w}`);
  const { body } = parseFrontMatter(fs.readFileSync(`.${s.url}`, 'utf8'));
  for (const k of ['title', 'file', 'gives', 'deep', 'prod']) if (!s[k]) fail(`missing ${k}`);
  for (const { slug, head } of refs(s.deep)) { used.add(slug); if (!heads[slug]) fail(`no chapter ${slug}`); else if (head && !heads[slug].includes(head)) fail(`no section "${head}" in ${slug}`); }
  for (const t of termLinks(body)) { seen.add(t); if (!terms.has(t)) fail(`no term ${t}`); }
  const blocks = parseStep(body), b = blocks.find((x) => x.kind === 'build');
  if (!b) { fail('no build'); continue; }
  for (const n of b.notes) if (!b.starter.includes(n.find)) fail(`note points at nothing: ${n.find}`);
  for (const c of blocks.filter((x) => x.options)) if (c.options.filter((o) => o.right).length !== 1 || c.options.some((o) => !o.reply)) fail(`choice: ${c.q || c.text}`);
  checks += b.checks.length;
  try { for (const r of run(b.solution, all, b)) if (!r[1]) fail(`solution fails "${r[0]}" ${r[2] || ''}`); } catch (e) { fail(`solution crashed: ${last(e)}`); }
  try { if (run(b.starter, { ...all, [s.file]: b.starter }, b).every((r) => r[1])) fail('starter already passes'); } catch { /* may crash */ }
  for (const p of blocks.filter((x) => x.kind === 'play')) {
    demo(p, fail, 'solution', { ...all, [s.file]: b.solution }, settings(p));
    demo(p, fail, 'starter', { ...all, [s.file]: b.starter }, [settings(p)[0]]);
  }
}
const alias = 'from whole import *\nfrom whole import __dict__ as _d\nglobals().update({k: v for k, v in _d.items() if not k.startswith("__")})\n';
for (const b of m.builds.filter((x, i) => i % of === shard - 1 && (!ONLY || ONLY.includes(x.slug)))) {
  const fail = (w) => bad.push(`${b.slug}: ${w}`), all = filesOf(b.slug), mine = m.steps.filter((x) => x.project === b.slug), { body } = parseFrontMatter(fs.readFileSync(`.${b.url}`, 'utf8'));
  for (const k of ['title', 'level', 'summary', 'teaches']) if (!b[k]) fail(`missing ${k}`);
  if (!['Start here', 'Small', 'Medium', 'Large', 'Expert'].includes(b.level)) fail('level');
  for (const t of termLinks(body)) if (!terms.has(t)) fail(`no term ${t}`);
  for (const p of (b.brief || '').split(',').map((x) => x.trim()).filter(Boolean)) if (!m.projects.some((x) => x.slug === p)) fail(`no brief ${p}`);
  const d = P.projects[b.slug].demo;
  if (d) demo(d, fail, 'solution', all, settings(d)); else if (b.slug !== 'contexttrace') fail('no demo');
  // From an empty file: every solution pasted into one file must pass every check.
  for (const g of new Set(mine.map((x) => x.stage || ''))) {
    const part = mine.filter((x) => (x.stage || '') === g), mods = part.map((x) => x.file.slice(0, -3));
    const whole = part.map((x) => P.projects[b.slug].solutions[x.file].split('\n').filter((l) => !mods.some((n) => l.startsWith(`from ${n} import`))).join('\n')).join('\n\n');
    const over = { ...all, ...Object.fromEntries(part.map((x) => [x.file, alias])), 'whole.py': whole };
    const names = part.flatMap((x) => signatures(P.projects[b.slug].solutions[x.file]).map((l) => l.match(/\w+ (\w+)/)[1])); names.forEach((n, i) => { if (names.indexOf(n) !== i) fail(`${g} defines ${n} twice`); });
    for (const x of part) { const q = P.projects[b.slug].parts[x.slug]; if (!signatures(P.projects[b.slug].solutions[x.file]).length) fail(`${x.slug} has no def`); try { for (const r of run('import whole as _w\nglobals().update({k: v for k, v in vars(_w).items() if not k.startswith("__")})', over, q)) if (!r[1]) fail(`from scratch, ${x.slug}: "${r[0]}" ${r[2] || ''}`); } catch (e) { fail(`from scratch, ${x.slug}: ${last(e)}`); } }
  }
}
for (const b of m.builds) { const mine = m.steps.filter((x) => x.project === b.slug), files = mine.map((x) => x.file.replace(/\.py$/, '')); mine.forEach((x, i) => { for (const [, a, c] of P.projects[b.slug].solutions[x.file].matchAll(/^(?:from (\w+) import|import ([\w, ]+))/gm)) for (const n of (a || c).split(/,\s*/)) if (files.indexOf(n) > i) bad.push(`${b.slug}/${x.slug}: uses ${n}.py, which comes later`); }); }
const slugs = [...m.steps, ...m.builds].map((x) => x.slug); slugs.forEach((n, i) => { if (slugs.indexOf(n) !== i) bad.push(`slug twice: ${n}`); });
for (const y of P.systems) for (const p of y.parts) if (!m.builds.some((b) => b.slug === p.project)) bad.push(`system ${y.name}: no project ${p.project}`);
for (const t of P.terms) for (const k of ['use', 'heard', 'means']) if (!t[k]) bad.push(`term ${t.slug}: missing ${k}`);
for (const t of P.terms) for (const l of termLinks(Object.values(t).join(' '))) if (!terms.has(l)) bad.push(`term ${t.slug}: no term ${l}`);
const names = P.terms.flatMap((t) => [t.name, ...t.also].map((n) => n.toLowerCase())); names.forEach((n, i) => { if (names.indexOf(n) !== i) bad.push(`term name twice: ${n}`); });
run(`import json, system, toolkit\n_r = [(q, ok, facts, system.ask(q)) for q, facts, ok in toolkit.QUESTIONS]\n_all = "\\n".join(f"{r['state']:10} {ok!s:6} {q}  ->  {r['answer']}" for q, ok, f, r in _r)\n_wrong = [q for q, ok, f, r in _r if (r["state"] == "answered") != ok or (ok and not all(x in r["answer"] for x in f))]\nopen("/project/_o", "w").write(json.dumps([_all, _wrong]))`, filesOf('contexttrace'));
const [text, wrong] = JSON.parse(py.FS.readFile('/project/_o', { encoding: 'utf8' }));
if (process.env.SHOW) console.log(text);
console.log(`${m.builds.length} projects, ${m.steps.length} steps in all, ${checks} checks, ${demos} demo runs, ${P.terms.length} terms (${seen.size} met in steps). System wrong on: ${wrong.join('; ') || 'nothing'}`);
if (of === 1) console.log('Chapters no step opens:', m.chapters.filter((c) => !used.has(c.slug)).map((c) => c.slug).join(', ') || 'none');
console.log(bad.length ? `${bad.length} problems` : 'all good'); bad.forEach((b) => console.log(' -', b));
process.exit(bad.length ? 1 : 0);
