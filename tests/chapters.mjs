// Checks that every theory chapter is built the way content/build/LESSONS.md says. Whether the code runs is checked by content.mjs.
import fs from 'node:fs';
import { manifest, parseFrontMatter } from '../server.mjs';

const m = await manifest(), bad = [];
const order = [...new Set(m.chapters.map((c) => c.part))], reading = [...m.chapters].sort((a, b) => order.indexOf(a.part) - order.indexOf(b.part) || a.n - b.n);   // the order the app shows
const known = { c: m.chapters, b: m.builds, s: m.steps, p: m.projects };
const words = (s) => s.split(/\s+/).filter((w) => /\w/.test(w)).length;
const only = process.env.ONLY?.split(',');
for (const c of m.chapters.filter((x) => !only || only.includes(x.slug))) {
  const { body } = parseFrontMatter(fs.readFileSync(`.${c.url}`, 'utf8')), fail = (what) => bad.push(`${c.slug}: ${what}`);
  const kinds = [], text = body.replace(/\r/g, '').replace(/^```([^\n]*)\n[\s\S]*?^```$/gm, (_, info) => `\n\n@@${kinds.push(info) - 1}\n\n`);
  const [intro, ...sections] = text.split(/^## /m);
  if (words(intro) < 60) fail(`the opening has ${words(intro)} words`);
  if (!/you can:\n\n- /.test(intro)) fail('the opening does not say what you can do afterwards');
  if (!sections.at(-1).startsWith('What to remember\n')) fail('does not end with "What to remember"');
  sections.forEach((s, i) => {
    const name = s.slice(0, s.indexOf('\n')), blocks = s.slice(name.length).split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean);
    if (words(s.replace(/^\|.*$/gm, '')) < 60) fail(`"${name}" explains too little`);
    blocks.forEach((b, j) => {
      const info = b.startsWith('@@') && kinds[b.slice(2)], prose = (x) => x && !/^(@@|\|)/.test(x);
      if (!info || info.startsWith('note') || info === 'quiz') return;
      if (!j) fail(`"${name}" begins with a block (${info})`);
      if (info.startsWith('python run') && !blocks.slice(j + 1).some(prose)) fail(`"${name}" does not say what "${info.slice(11)}" showed`);
    });
  });
  const at = reading.indexOf(c), near = { next: reading[at + 1]?.slug, last: reading[at - 1]?.slug };
  for (const [, which, slug] of body.matchAll(/\[the (next|last) chapter\]\(#\/c\/([\w-]+)/gi)) if (slug !== near[which]) fail(`the ${which} chapter is ${near[which]}, not ${slug}`);
  if (near.next && !sections.at(-1).includes(`(#/c/${near.next})`)) fail(`the recap does not lead to ${near.next}`);
  for (const [, k, slug] of body.matchAll(/\]\(#\/(\w)\/([\w-]+)/g)) if (!known[k]?.some((x) => x.slug === slug)) fail(`link to unknown ${k}/${slug}`);
}
console.log(`${m.chapters.length} chapters: ${bad.length ? `${bad.length} problems` : 'all good'}`);
bad.forEach((b) => console.log(' -', b));
process.exit(bad.length ? 1 : 0);
