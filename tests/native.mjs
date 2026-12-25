// Writes every project to a folder, zips and unzips it as the page does, and runs it with this computer's Python.
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import { execFile } from 'node:child_process';import { promisify } from 'node:util';
import { manifest, project } from '../server.mjs';
const run = promisify(execFile), src = fs.readFileSync('app/build.js', 'utf8'), util = fs.readFileSync('app/util.js', 'utf8');
const CHECK = eval(src.match(/^const CHECK = (`[\s\S]*?^`);/m)[1]);
const { zip } = await import(`data:text/javascript,${encodeURIComponent(util.slice(util.indexOf('const CRC'), util.indexOf('\nexport', util.indexOf('export function zip') + 9)))}`);
const only = process.argv[2]?.split(','), P = await project(), m = await manifest(), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fieldbook-')); let bad = 0;
const py = process.platform === 'win32' ? 'py' : 'python3';
const jobs = m.builds.filter((b) => !only || only.includes(b.slug));
async function one(b) {
  const p = P.projects[b.slug], out = { ...p.lib, ...p.solutions, 'view.py': P.lib['view.py'], 'check.py': CHECK };
  out['checks.json'] = JSON.stringify(m.steps.filter((s) => s.project === b.slug).map((s) => ({ file: s.file, helpers: p.parts[s.slug].helpers, checks: p.parts[s.slug].checks.map((c) => [c.label, c.expr]) })));
  const z = path.join(dir, `${b.slug}.zip`); fs.writeFileSync(z, Buffer.from(await zip(Object.fromEntries(Object.entries(out).map(([n, t]) => [`${b.slug}/${n}`, t]))).arrayBuffer()));
  try { await run(py, ['-B', '-c', 'import sys,zipfile; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; z.extractall(sys.argv[2])', z, dir]); const r = await run(py, ['-B', 'check.py'], { cwd: path.join(dir, b.slug), env: { ...process.env, PYTHONUTF8: '1', PYTHONDONTWRITEBYTECODE: '1' } }); console.log('ok', b.slug, r.stdout.trim().split('\n').length, 'files'); } catch (e) { bad++; console.log('FAIL', b.slug, String(e.stdout || e.message).split('\n').filter((l) => !l.startsWith('ok')).slice(0, 5).join(' | ')); }
}
try {
  for (let i = 0; i < jobs.length; i += 3) await Promise.all(jobs.slice(i, i + 3).map(one));
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
process.exit(bad ? 1 : 0);
