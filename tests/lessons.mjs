// The teaching standard for lessons (content/build/LESSONS.md): every lesson explains, shows, asks, and leads on.
// It also runs each worked example with the project's finished files and compares what it prints.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { manifest, project, parseFrontMatter } from '../server.mjs';
import { parseStep } from '../app/steps.js';
const ONLY = process.env.ONLY?.split(','), m = await manifest(), P = await project(), bad = [], jobs = [];
const steps = m.steps.filter((s) => !ONLY || ONLY.includes(s.project)), words = (t) => t.replace(/^```[\s\S]*?^```$/gm, '').trim().split(/\s+/).filter(Boolean).length;
for (const s of steps) {
  const fail = (w) => bad.push(`${s.project}/${s.slug}: ${w}`), { body } = parseFrontMatter(fs.readFileSync(`.${s.url}`, 'utf8'));
  const blocks = parseStep(body), at = blocks.findIndex((b) => b.kind === 'build'), before = blocks.slice(0, at), after = blocks.slice(at + 1);
  const talk = before.filter((b) => b.kind === 'md').map((b) => b.text).join('\n'), recap = after.filter((b) => b.kind === 'md').map((b) => b.text).join('\n');
  if (words(talk) < 120) fail(`explains in only ${words(talk)} words`);
  if (!/^## /m.test(talk)) fail('no headings');
  if (!/^```python$/m.test(talk)) fail('no worked example');
  if (!before.some((b) => b.options)) fail('no question before the exercise');
  if (words(recap) < 20) fail('no recap that leads on');
  const files = { ...P.lib, ...P.projects[s.project].lib, ...P.projects[s.project].solutions };
  for (const [, code, out] of body.matchAll(/^```python\n([\s\S]*?)^```\n+(?:```output\n([\s\S]*?)^```$)?/gm)) jobs.push({ who: `${s.project}/${s.slug}`, code, out: out ?? null, files });
}
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lessons-')), py = process.platform === 'win32' ? 'py' : 'python3';
fs.writeFileSync(path.join(dir, 'jobs.json'), JSON.stringify(jobs));
fs.writeFileSync(path.join(dir, 'go.py'), `import json, sys, os, io, tempfile, contextlib, importlib
sys.dont_write_bytecode = True
here = os.path.dirname(os.path.abspath(__file__))
for j in json.load(open(os.path.join(here, "jobs.json"), encoding="utf-8")):
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as d:
        for n, t in j["files"].items(): open(os.path.join(d, n), "w", encoding="utf-8").write(t)
        for n in j["files"]: sys.modules.pop(n[:-3], None)
        importlib.invalidate_caches(); sys.path.insert(0, d); os.chdir(d); got = io.StringIO(); err = ""
        with contextlib.redirect_stdout(got):
            try: exec(compile(j["code"], "example", "exec"), {"__name__": "example"})
            except BaseException as e: err = f"{type(e).__name__}: {e}"
        sys.path.remove(d); os.chdir(here)
        clean = lambda t: "\\n".join(l.rstrip() for l in t.strip().split("\\n"))
        if err: print(f"{j['who']}: example stops with {err}")
        elif j["out"] is None and got.getvalue().strip(): print(f"{j['who']}: example prints something the lesson does not show:\\n{got.getvalue()}")
        elif j["out"] is not None and clean(got.getvalue()) != clean(j["out"]): print(f"{j['who']}: example really prints:\\n{got.getvalue()}")
`);
try { const o = execFileSync(py, ['-B', path.join(dir, 'go.py')], { encoding: 'utf8', env: { ...process.env, PYTHONUTF8: '1' } }).trim(); if (o) bad.push(o); } catch (e) { bad.push(String(e.stdout) + String(e.stderr).slice(-800)); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
console.log(`${steps.length} lessons, ${jobs.length} worked examples: ${bad.length ? `${bad.length} problems` : 'all good'}`); bad.forEach((b) => console.log(' -', b));
process.exit(bad.length ? 1 : 0);
