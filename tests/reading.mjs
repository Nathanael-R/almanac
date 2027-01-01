// Checks that the text is easy to read: short sentences, plain words, no stock phrases. The rules are in content/build/LESSONS.md.
// It cannot tell whether a text is good. It only finds what is probably tiring.
import fs from 'node:fs';
import { PICTURES, draw } from '../draw-media.mjs';
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : e.name.endsWith('.md') && e.name !== 'LESSONS.md' ? [`${d}/${e.name}`] : []));
const LONGEST = 32, HARDEST = 7;
const STOCK = /\b(delve|seamless(ly)?|leverag(e|es|ing)|game.chang\w+|cutting.edge|effortless(ly)?|crucial(ly)?|pivotal|genuinely|holistic|razor-sharp|supercharg\w+|it is worth noting|in essence|when it comes to|in today's|additionally|showcas\w+|underscor(e|es|ed|ing) (the|how|that)|foster(s|ing)|garner\w*|bolster\w*|tapestry|testament|meticulous\w*|interplay|intricate|vibrant|myriad|plethora|multifaceted|empower\w*|transformative|groundbreaking|ever-evolving|deep dive|at its core|simply put,|surprisingly (?!high)|not only \w+[^.]{0,60} but also)\b|[^`]—[^`]/i;
// Signs of AI writing that are fine once, but not all the time. At most this many for every 10,000 words.
const HABITS = [['"X, and not Y" contrasts', /, (and )?not (just|only|simply|merely|the|a|an|by|from|in|on|with|for) /g, 5], ['bold inside sentences', /(?<=[a-z,] )\*\*[^*]+\*\*/g, 40]];
const read = (f) => fs.readFileSync(f, 'utf8').replace(/\r/g, '').split('\n');
const groups = new Map(), bad = [];
const add = (group, file, line, text) => { if (/[a-z]{2}/i.test(text || '')) { if (!groups.has(group)) groups.set(group, []); groups.get(group).push({ file, line, text }); } };

// Running text and side notes of the lessons, chapters and briefs. Code, tables and headings are left out.
for (const [group, dir] of [['lessons', 'content/build/projects'], ['chapters', 'content/chapters'], ['briefs', 'content/projects']]) for (const f of walk(dir)) {
  let front = 0, fence = null;
  read(f).forEach((l, i) => {
    if (l === '---' && front < 2 && (i === 0 || front === 1)) { front++; return; }
    if (front === 1) { const m = l.match(/^(summary|prod|gives): (.*)/); if (m) add(group, f, i + 1, m[2]); return; }
    const m = l.match(/^`{3,}(\w*)/);
    if (m) { fence = fence === null ? m[1] : null; return; }
    if (fence === 'note') add('side notes', f, i + 1, l);
    else if (fence === null && !/^[|#]/.test(l)) add(group, f, i + 1, l);
  });
}
read('content/build/terms.md').forEach((l, i) => { const m = l.match(/^(explain|example|prod|use|means): (.*)/); if (m) add('glossary', 'content/build/terms.md', i + 1, m[2]); });
read('content/build/pictures.md').forEach((l, i) => { const at = l.startsWith('# ') ? l.lastIndexOf(' | ') : l.indexOf(' :: '); if (at > 0) add('captions', 'content/build/pictures.md', i + 1, l.slice(at + 3)); });

// The overview pictures: few words, and the files are the ones that draw-media.mjs makes.
for (const slug of Object.keys(PICTURES)) {
  const svg = draw(slug), f = `content/media/${slug}.svg`, said = [...svg.matchAll(/<text [^>]*>([^<]*)/g)].map((m) => m[1]);
  if (!fs.existsSync(f) || fs.readFileSync(f, 'utf8').replace(/\r/g, '') !== svg) bad.push(`${f} is out of date: run node draw-media.mjs`);
  const n = said.join(' ').split(/\s+/).length;
  if (n > 90) bad.push(`${f} has ${n} words, more than 90`);
  add('pictures', f, 1, said.join(' '));
}
for (const f of fs.readdirSync('content/media').filter((x) => x.endsWith('.svg'))) if (!PICTURES[f.slice(0, -4)]) bad.push(`content/media/${f} is not in draw-media.mjs`);

const syllables = (w) => { const s = w.toLowerCase().replace(/[^a-z]/g, ''); return s.length <= 3 ? 1 : Math.max(1, (s.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').match(/[aeiouy]{1,2}/g) || []).length); };
const plain = (t) => t.replace(/`[^`]*`/g, 'code').replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, '$1').replace(/\[\[([^\]]*)\]\]/g, '$1').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_]/g, '');
for (const [group, items] of groups) {
  let S = 0, W = 0, Y = 0;
  for (const { file, line, text } of items) {
    const stock = text.match(STOCK);
    if (stock) bad.push(`${file}:${line} says "${stock[0]}"`);
    for (const s of plain(text).split(/(?<=[.!?:]["”)]?)\s+|\s>>?\s/)) {
      const w = s.split(/\s+/).filter((x) => /[a-z]/i.test(x));
      if (!w.length) continue;
      if (w.length > LONGEST && group !== 'pictures') bad.push(`${file}:${line} has a sentence of ${w.length} words: ${w.slice(0, 8).join(' ')}…`);
      S++; W += w.length; Y += w.reduce((n, x) => n + syllables(x), 0);
    }
  }
  for (const [name, re, most] of HABITS) {
    const n = items.reduce((sum, x) => sum + (x.text.match(re) || []).length, 0) / W * 10000;
    if (W > 5000 && n > most && !(group === 'side notes' && name.startsWith('bold'))) bad.push(`${group}: ${name}, ${n.toFixed(1)} for every 10,000 words, more than ${most}`);
  }
  const grade = 0.39 * W / S + 11.8 * Y / W - 15.59;  // the Flesch-Kincaid school grade
  console.log(`${group.padEnd(11)} ${String(W).padStart(7)} words, ${(W / S).toFixed(1)} per sentence, school grade ${grade.toFixed(1)}`);
  if (grade > HARDEST) bad.push(`${group}: school grade ${grade.toFixed(1)}, more than ${HARDEST}`);
}
console.log(bad.length ? `${bad.length} problems:\n${bad.join('\n')}` : 'all good');
process.exitCode = bad.length ? 1 : 0;
