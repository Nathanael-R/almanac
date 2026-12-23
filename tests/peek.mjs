// Shows what a project's demos say in every named situation: node tests/peek.mjs llm-gateway [title part]
import fs from 'node:fs';import { loadPyodide } from 'pyodide';import { manifest, project, parseFrontMatter } from '../server.mjs';import { parseStep } from '../app/steps.js';
const [,, slug, want = ''] = process.argv, m = await manifest(), P = await project(), py = await loadPyodide(), p = P.projects[slug];
py.FS.mkdirTree('/project');py.runPython('import sys\nsys.path.insert(0,"/project")');
for (const [n, t] of Object.entries({ ...P.lib, ...p.lib, ...p.solutions })) py.FS.writeFile(`/project/${n}`, t);
for (const s of [...m.steps.filter((x) => x.project === slug), m.builds.find((b) => b.slug === slug)]) for (const b of parseStep(parseFrontMatter(fs.readFileSync(`.${s.url}`, 'utf8')).body).filter((x) => x.kind === 'play' && x.title.includes(want))) {
  let sets = [{}]; for (const c of b.controls) { const vs = c.type === 'pick' ? c.opts.map((o) => o[0]) : c.type === 'select' ? c.list : c.type === 'check' ? [true, false] : c.type === 'range' ? [c.min, c.value, c.max] : [c.value]; sets = sets.flatMap((v) => vs.map((x) => ({ ...v, [c.name]: x }))); }
  for (const v of sets.slice(0, 12)) { console.log(`\n## ${b.title} ${JSON.stringify(v)}`); try { py.runPython(`import json as _j\nglobals().update(_j.loads(${JSON.stringify(JSON.stringify(v))}))\n${b.code}`, { globals: py.toPy({}) }); } catch (e) { console.log(String(e.message).slice(-300)); } for (const o of JSON.parse(py.runPython('import view\nview._take()'))) console.log('  ', JSON.stringify(o).slice(0, 700)); }
}
