// Reads the build steps and the term list. Pure functions, shared by the browser, the server and the tests.
export const options = (lines) => lines.filter((l) => /^[-+] /.test(l)).map((l) => { const [text, reply = ''] = l.slice(2).split(' >> '); return { text, reply, right: l[0] === '+' }; });
function parts(text) {
  const [head, ...rest] = text.split(/^=== ?/m);
  return { head, ...Object.fromEntries(rest.map((s) => { const i = s.indexOf('\n'); return [s.slice(0, i).trim(), s.slice(i + 1).replace(/\s+$/, '')]; })) };
}
const control = (l) => {
  if (l.startsWith('look :: ')) return { type: 'look', text: l.slice(8) };
  const m = l.match(/^(range|text|select|check|pick) (\w+) = (.*?) :: (.*)$/);
  if (!m) throw new Error(`Bad control: ${l}`);
  const [, type, name, v, label] = m;
  if (type === 'range') { const [min, max, step, value] = v.split(' ').map(Number); return { type, name, label, min, max, step, value }; }
  // pick: named situations, "value:What it means, value:What it means"
  if (type === 'pick') { const list = v.split(/,\s+(?=[\w.-]+:)/).map((s) => { const i = s.indexOf(':'); return [s.slice(0, i), s.slice(i + 1)]; }), num = list.every(([a]) => a !== '' && !Number.isNaN(Number(a))); const opts = list.map(([a, b]) => [num ? Number(a) : a, b]); const value = opts[0][0]; if (num) opts.sort((a, b) => a[0] - b[0]); return { type, name, label, opts, value }; } // the first one named is the start; numbers are shown in order
  if (type === 'select') { const list = v.split(',').map((s) => s.trim()); return { type, name, label, list, value: list[0] }; }
  return { type, name, label, value: type === 'check' ? v === 'on' : v };
};
export function parseStep(body) {
  const out = [];
  let at = 0;
  const md = (s) => { if (s.trim()) out.push({ kind: 'md', text: s }); };
  for (const m of body.matchAll(/^```([^\n]*)\n([\s\S]*?)^```$/gm)) {
    const [kind, ...rest] = m[1].split(' '), title = rest.join(' '), text = m[2];
    if (!['predict', 'build', 'play', 'work'].includes(kind)) continue;
    md(body.slice(at, m.index)); at = m.index + m[0].length;
    const lines = text.trim().split('\n');
    if (kind === 'predict') out.push({ kind, q: lines[0].replace(/^Q: /, ''), options: options(lines) });
    if (kind === 'work') out.push({ kind, who: title, text: lines.filter((l) => !/^[-+] /.test(l)).join('\n'), options: options(lines) });
    if (kind === 'play') { const i = text.indexOf('===\n'); const cs = text.slice(0, i).trim().split('\n').filter(Boolean).map(control); out.push({ kind, title, look: cs.find((c) => c.type === 'look')?.text, controls: cs.filter((c) => c.type !== 'look'), code: text.slice(i + 4) }); }
    if (kind === 'build') {
      const p = parts(text);
      out.push({ kind, task: p.task, starter: p.starter, solution: p.solution, hint: p.hint, helpers: p.helpers || '',
        notes: (p.lines || '').split('\n').filter(Boolean).map((l) => { const [find, ...t] = l.split(' :: '); return { find, text: t.join(' :: ') }; }),
        checks: p.check.split('\n').filter(Boolean).map((l) => { const [label, expr, tip] = l.split(' :: '); return { label, expr, tip }; }) });
    }
  }
  md(body.slice(at));
  return out;
}
export const refs = (s = '') => s.split('|').map((x) => x.trim()).filter(Boolean).map((x) => { const [slug, head] = x.split('#'); return { slug, head }; });
export const termLinks = (s) => [...s.matchAll(/\[\[([a-z][a-z0-9-]*)(?:\|([^\]]+))?\]\]/g)].map((m) => m[1]);
export function parseTerms(raw) {
  return raw.replace(/\r\n/g, '\n').split(/^# /m).slice(1).map((b) => {
    const [head, ...lines] = b.trim().split('\n'), [slug, name, kind] = head.split('|').map((s) => s.trim());
    const t = { slug, name, kind, also: [], what: '' };
    for (const l of lines) { const m = l.match(/^(group|explain|example|also|use|here|prod|heard|means|not): (.*)$/); if (!m) t.what += (t.what ? ' ' : '') + l; else t[m[1]] = m[1] === 'also' ? m[2].split(',').map((s) => s.trim()) : m[2]; }
    return t;
  });
}
// "# System | one line", then one part per line: name | what it does | names you will see | project
export const parseSystems = (raw) => raw.replace(/\r\n/g, '\n').split(/^# /m).slice(1).map((b) => {
  const [head, ...lines] = b.trim().split('\n'), [name, what] = head.split(' | ');
  return { name, what, parts: lines.filter(Boolean).map((l) => { const [part, does, names, project] = l.split(' | '); return { part, does, names, project }; }) };
});
// The names a from-scratch version must contain: every top-level def and class of the solution.
export const signatures = (code) => code.split('\n').filter((l) => /^(def|class) [a-zA-Z]/.test(l)).map((l) => l.replace(/:\s*(#.*)?$/, ''));

// "slug: 6 chunking strategy | how the two connect | words that pick the passage"
export function parseBookMap(raw) {
  const out = { steps: {}, terms: {} }; let kind;
  for (const l of raw.split(/\r?\n/)) {
    if (/^\[\w+\]$/.test(l)) { kind = l.slice(1, -1); continue; }
    const m = l.match(/^([a-z0-9-]+): (\d+) ([^|]+)\|([^|]*)\|(.*)$/);
    if (m && kind) out[kind][m[1]] = { ch: Number(m[2]), head: m[3].trim(), why: m[4].trim(), words: m[5].trim() };
  }
  return out;
}
// Small puzzles, outside links and the roadmap: plain text files in content/build.
const rowsOf = (text) => text.split(/\r?\n/).filter((l) => l.trim() && !/^# /.test(l));
export function parseTeasers(text) {
  const out = {}; let slug;
  for (const l of rowsOf(text)) { if (l.startsWith('@ ')) out[slug = l.slice(2).trim()] = { q: '', lines: [] }; else if (l.startsWith('Q: ')) out[slug].q = l.slice(3); else out[slug].lines.push(l); }
  return Object.fromEntries(Object.entries(out).map(([k, t]) => [k, { q: t.q, options: options(t.lines) }]));
}
export function parseLinks(text) {
  const out = []; let kind, slug;
  for (const l of rowsOf(text)) { if (l.startsWith('@ ')) { [, kind, slug] = l.split(' '); continue; } const [how, title, url, why, at = ''] = l.split(' | ').map((x) => x.trim()); out.push({ kind, slug, how, title, url, why, steps: at.split(' ').filter(Boolean) }); }
  return out;
}
export function parseRoadmap(text) {
  const out = [];
  for (const l of rowsOf(text)) {
    if (l.startsWith('## ')) { const [name, say] = l.slice(3).split(' | '); out.push({ name, say, topics: [] }); continue; }
    const i = l.search(/: [bsct]\//);
    out.at(-1).topics.push({ name: l.slice(0, i), refs: l.slice(i + 2).split(/ (?=[bsct]\/)/).map((r) => { const [slug, ...head] = r.slice(2).split('#'); return { kind: r[0], slug, head: head.join('#') }; }) });
  }
  return out;
}
