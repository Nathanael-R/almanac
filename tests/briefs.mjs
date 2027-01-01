// Checks that every real-world brief is built the way content/build/LESSONS.md says. Whether the code runs is checked by content.mjs.
import fs from 'node:fs';
import { manifest, parseFrontMatter } from '../server.mjs';

const m = await manifest(), bad = [];
const known = { c: m.chapters, b: m.builds, s: m.steps, p: m.projects };
const words = (s) => s.split(/\s+/).filter((w) => /\w/.test(w)).length;
const only = process.env.ONLY?.split(',');
m.projects.forEach((p, at) => {
  if (only && !only.includes(p.slug)) return;
  const { meta, body } = parseFrontMatter(fs.readFileSync(`.${p.url}`, 'utf8')), fail = (what) => bad.push(`${p.slug}: ${what}`);
  const kinds = [], text = body.replace(/\r/g, '').replace(/^```([^\n]*)\n[\s\S]*?^```$/gm, (_, info) => `\n\n@@${kinds.push(info) - 1}\n\n`);
  const [intro, ...sections] = text.split(/^## /m), names = sections.map((s) => s.slice(0, s.indexOf('\n')));
  if (words(intro) < 60) fail(`the opening has ${words(intro)} words`);
  if (!/you can:\n\n- /.test(intro)) fail('the opening does not say what you can do afterwards');
  if (!intro.includes('](#/b/')) fail('the opening does not name a project to do first');
  for (const n of meta.needs.split(',').map((x) => x.trim())) if (!body.includes(`(#/c/${n})`)) fail(`never links the chapter it needs: ${n}`);
  if (names.at(-1) !== 'What to remember') fail('does not end with "What to remember"');
  const stages = names.filter((n) => /^Stage /.test(n));
  stages.forEach((n, i) => { if (!n.startsWith(`Stage ${i + 1}: `)) fail(`"${n}" is not stage ${i + 1}`); });
  const path = sections[names.indexOf('How the stages connect')] || '';
  if ((path.match(/^\d+\. /gm) || []).length !== stages.length) fail('"How the stages connect" does not list every stage');
  sections.forEach((s, i) => {
    const name = names[i], stage = stages.includes(name), blocks = s.slice(name.length).split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean), prose = (x) => x && !/^(@@|\|)/.test(x);
    const n = words(s.slice(name.length).replace(/^(\||@@).*$/gm, '')), least = stage ? 80 : 20;
    if (n < least) fail(`"${name}" explains too little (${n} words)`);
    if (!prose(blocks[0])) fail(`"${name}" begins with a block`);
    if (stage && !s.includes('**Finished when** ')) fail(`"${name}" does not say when it is finished`);
    blocks.forEach((b, j) => { const info = b.startsWith('@@') && kinds[b.slice(2)]; if (info && info.startsWith('python run') && !blocks.slice(j + 1).some(prose)) fail(`"${name}" does not say what "${info.slice(11)}" showed`); });
  });
  for (const [x] of body.matchAll(/\b(chapter|project) \d+/gi)) fail(`"${x}": the app shows no numbers, so use a link`);
  const next = m.projects[at + 1];
  if (next && !sections.at(-1).includes(`(#/p/${next.slug})`)) fail(`the recap does not lead to ${next.slug}`);
  for (const [, k, slug] of body.matchAll(/\]\(#\/(\w)\/([\w-]+)/g)) if (!known[k]?.some((x) => x.slug === slug)) fail(`link to unknown ${k}/${slug}`);
});
console.log(`${m.projects.length} briefs: ${bad.length ? `${bad.length} problems` : 'all good'}`);
bad.forEach((b) => console.log(' -', b));
process.exit(bad.length ? 1 : 0);
