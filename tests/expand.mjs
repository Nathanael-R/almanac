// Turns short step notes into step files: node tests/expand.mjs notes.txt
// A starter is the solution with bugs planted in it: "right ==> wrong :: note".
import fs from 'node:fs';
const root = 'content/build/projects', nl = (s) => s.replace(/\\\\n|\\n/g, (m) => (m.length > 2 ? '\\n' : '\n'));
const OLD = 'The parts that do the work', NEW = 'The working program';
fs.mkdirSync(root, { recursive: true });
for (const b of fs.readFileSync(process.argv[2], 'utf8').replaceAll('\r', '').split(/^@@@ /m).slice(1)) {
  const i = b.indexOf('\n'), where = b.slice(0, i).trim(), [dir, name] = where.split('/'), text = b.slice(i + 1).trimEnd();
  fs.mkdirSync(`${root}/${dir}`, { recursive: true });
  if (name === 'project.md') { fs.writeFileSync(`${root}/${where}`, `---\n${text.replace(/^---\n/, '')}\n`); continue; }
  if (name.endsWith('.py')) { fs.writeFileSync(`${root}/${where}`, `${text}\n`); continue; }
  const cut = text.indexOf('\n---\n'), head = text.slice(0, cut), parts = text.slice(cut + 5).split(/^=== (task|bugs|check|helpers|hint|solution|after)$/m), p = { intro: parts[0].trim() };
  for (let k = 1; k < parts.length; k += 2) p[parts[k]] = parts[k + 1].replace(/^\n|\s+$/g, '');
  let starter = p.solution; const notes = [];
  // A bug may span lines; it ends with the line that holds the note. An empty right-hand side removes code, and the note then points at the line before it.
  const bugs = []; let open = '';
  for (const l of p.bugs.split('\n')) { open += (open ? '\n' : '') + l; if (l.includes(' :: ')) { bugs.push(open); open = ''; } }
  for (const l of bugs) {
    const at = l.lastIndexOf(' :: '), [right, wrong = ''] = l.slice(0, at).split(' ==> ').map(nl);
    if (starter.split(right).length !== 2) { console.log(`${where}: found ${starter.split(right).length - 1} times: ${right}`); process.exitCode = 1; continue; }
    const spot = starter.indexOf(right); starter = starter.replace(right, () => wrong);
    const lineAt = (i) => starter.slice(starter.lastIndexOf('\n', i - 1) + 1, (starter.indexOf('\n', i) + 1 || starter.length + 1) - 1).trim();
    notes.push(`${wrong.split('\n').find((x) => x.trim())?.trim() || (starter[spot - 1] === '\n' ? starter.slice(0, spot).trimEnd().split('\n').pop().trim() : lineAt(spot))} :: ${l.slice(at + 4)}`);
  }
  const lines = head.split('\n'); if (!/^stage: /m.test(head)) lines.splice(1, 0, `stage: ${NEW}`);
  fs.writeFileSync(`${root}/${dir}/${name}.md`, `---\n${lines.join('\n')}\n---\n${p.intro}\n\n\`\`\`build\n=== task\n${p.task}\n=== starter\n${starter}\n=== lines\n${notes.join('\n')}\n=== check\n${p.check}\n=== helpers\n${p.helpers || ''}\n=== hint\n${p.hint}\n=== solution\n${p.solution}\n\`\`\`\n${p.after ? `\n${p.after}\n` : ''}`);
  for (const f of fs.readdirSync(`${root}/${dir}`).filter((x) => /^\d.*\.md$/.test(x))) { const q = `${root}/${dir}/${f}`, t = fs.readFileSync(q, 'utf8'); if (!/^stage:/m.test(t.split('\n---\n')[0])) fs.writeFileSync(q, t.replace(/^(---\ntitle: .*\n)/, `$1stage: ${OLD}\n`)); }
}
