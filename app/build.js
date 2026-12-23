// The builds: many projects, each growing step by step, and a page that reacts to them.
import { h, esc, store, copy, download, zip } from '/util.js';
import { editor, highlight, md, mdInline, renderPage, grade } from '/render.js';
import { run, stop, isBusy } from '/run.js';
import { parseStep, refs, signatures, parseBookMap } from '/steps.js';
import { parsePictures, picture } from '/pictures.js';
import { explainer } from '/explain.js';
import { watcher } from '/watch.js';
import { deck, cardsOf, termsOf, teaser, further } from '/practice.js';
import { books, shareOut, termQuote, mappedQuote, sectionsOf, sectionItem, quoteBox, parseRefs } from '/book.js';

export const P = await (await fetch('/api/project')).json();
export const terms = new Map(P.terms.map((t) => [t.slug, t]));
let M, body, dock, openTutor, steps, builds;
// ---------- drawings, and where they belong ----------
export const pictures = parsePictures(P.pictures);
export const places = { home: [], project: {}, step: {}, term: {}, chapter: {} };
for (const l of P.places.split(/\r?\n/)) { const m = l.match(/^(\w+)(?: (.*?))?: (.+)$/); if (!m) continue; const names = m[3].split(' '); if (m[1] === 'home') places.home = names; else places[m[1]][m[2]] = names; }
export const drawing = (name, compact) => (pictures.has(name) ? picture(pictures.get(name), { rich: richInline, compact }) : explainer(name));
const drawings = (names = []) => names.map((n) => drawing(n));
const link = (s) => `#/s/${s.slug}`;
export const isBuilt = (s) => Boolean(store.get().built[s.slug]);
export function setup(ctx) {
  ({ M, body, dock, openTutor } = ctx);
  steps = M.steps;
  builds = M.builds.map((b) => ({ ...b, steps: steps.filter((s) => s.project === b.slug) }));
}
const projectOf = (s) => builds.find((b) => b.slug === s.project);
const stagesOf = (b) => [...new Set(b.steps.map((s) => s.stage || ''))].map((name) => ({ name, steps: b.steps.filter((s) => (s.stage || '') === name) }));
const openIn = (b) => b.steps.find((s) => !isBuilt(s));
const doneIn = (b) => b.steps.filter(isBuilt).length;
// The step you were on, else the next one in that project, else the first open one anywhere.
export const nextStep = () => { const last = steps.find((s) => s.slug === store.get().lastStep); return (last && (isBuilt(last) ? openIn(projectOf(last)) : last)) || steps.find((s) => !isBuilt(s)); };

// ---------- running your project ----------
// Your finished files, and the book's finished version of any file you have not built yet.
function files(project, over = {}) {
  const p = P.projects[project], out = { ...P.lib, ...p.lib, ...p.solutions };
  for (const s of steps.filter((x) => x.project === project)) { const b = store.get().built[s.slug]; if (b) out[s.file] = b.code; }
  return { ...out, ...over };
}
let line = Promise.resolve();
export function runProject(code, opts = {}) {
  const job = line.then(async () => { while (isBusy()) await new Promise((r) => setTimeout(r, 40)); return opts.skip?.() ? null : run(code, { ...opts, files: files(opts.project, opts.over) }); });
  line = job.catch(() => {});
  return job;
}

// ---------- terms ----------
const inline = (t) => t && (/[A-Z0-9]/.test(t.name.slice(1)) ? t.name : t.name.toLowerCase());
export const linkTerms = (s) => s.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, slug, text) => { const t = terms.get(slug); return `<button class="term" data-term="${esc(slug)}">${esc(text || inline(t) || slug)}</button>`; });
const rich = (s) => md(linkTerms(s));
export const richInline = (s) => mdInline(linkTerms(s));
const KINDS = { ai: 'AI engineering', software: 'Software basics', ops: 'Running it in production' };
// ---------- your own book, where it helps ----------
export function bookTopic(s) {
  const slugs = [...new Set([...P.projects[s.project].parts[s.slug].terms, ...findTerms(`${s.title}. ${s.gives}. ${s.prod || ''}`).found])], deep = (s.deep || '').split('|').map((d) => d.trim().split('#'));
  return { names: slugs.flatMap((n) => [terms.get(n).name, ...terms.get(n).also]), topic: deep.map(([, head]) => head || '').join(' '), query: `${s.title} ${s.gives}`, refs: deep.flatMap(([slug]) => parseRefs(M.chapters.find((c) => c.slug === slug)?.book)) };
}
export const bookMap = parseBookMap(P.bookMap);
const later = (make) => { const spot = h('div'); make().then((el) => { if (el) spot.replaceWith(el); else spot.remove(); }).catch(() => spot.remove()); return spot; };
const stepQuote = (s) => later(async () => {
  const list = projectOf(s).steps, used = new Set(); let q = null;
  // Earlier lessons choose first, so no passage comes twice in a project.
  for (const x of list) { const e = bookMap.steps[x.slug]; if (e) { const y = await mappedQuote(e, used); if (x === s) q = y; } if (x === s) break; }
  q ||= (await books()).length ? (await shareOut(list.map((x) => [x.slug, bookTopic(x)]))).get(s.slug) : null;
  return q && quoteBox(q);
});
const projectReading = (b) => later(async () => {
  if (!(await books()).length) return h('p', { class: 'muted' }, 'Reading “AI Engineering” by Chip Huyen? ', h('a', { href: '#/library' }, 'Add your copy'), ' and its matching sections appear in the lessons.');
  const list = await sectionsOf(b.steps, bookMap);
  return list.length > 0 && h('section', { class: 'readlist' }, h('h2', {}, 'Read along in your book'), h('p', { class: 'muted' }, 'The sections of AI Engineering behind this project, in the order you need them.'), h('ul', {}, list.map((s) => sectionItem(s))));
});
// From the book to the code: every section that has a lesson, by chapter.
const CHAPTERS = ['', 'Building AI applications', 'Understanding foundation models', 'Evaluation methodology', 'Evaluate AI systems', 'Prompt engineering', 'RAG and agents', 'Finetuning', 'Dataset engineering', 'Inference optimization', 'Architecture and user feedback'];
export const bookIndex = () => later(async () => {
  const list = await sectionsOf(steps, bookMap), byCh = new Map();
  for (const s of list) { const [ch] = s.label.split(' › '); byCh.set(ch, [...(byCh.get(ch) || []), s]); }
  const order = [...byCh].sort((x, y) => parseInt(x[0].slice(8)) - parseInt(y[0].slice(8)));
  return list.length > 0 && h('section', { class: 'readlist wide' }, h('h2', {}, 'From the book to your code'), h('p', { class: 'muted' }, 'Just read a chapter? Here is what you can build from it.'), h('div', { class: 'chs' }, order.map(([ch, ss]) => h('details', {}, h('summary', {}, `${ch}: ${CHAPTERS[ch.slice(8)]}`, h('small', {}, ` ${ss.reduce((n, s) => n + s.steps.length, 0)} lessons`)), h('ul', {}, ss.sort((x, y) => x.book.passages.indexOf(x.docs[0]) - y.book.passages.indexOf(y.docs[0])).map((s) => sectionItem(s, s.label.split(' › ').slice(1).join(': '))))))));
});
export function termCard(t, { from, plain } = {}) {
  store.save((s) => { (s.met ??= {})[t.slug] ??= Date.now(); if (!s.cards[`term:${t.slug}`]) s.cards[`term:${t.slug}`] = { box: 0, due: Date.now() + 864e5 }; });
  const where = t.steps.map((slug) => steps.find((s) => s.slug === slug)).filter((s) => s && s.slug !== from);
  const row = (label, text) => text && [h('dt', {}, label), h('dd', { html: richInline(text) })];
  return h('div', { class: 'termcard' }, h('h2', {}, t.name), h('p', { class: 'def', html: richInline(t.what) }), !plain && (places.term[t.slug] || []).map((n) => drawing(n, true)), !plain && later(async () => { const q = await termQuote(t, bookMap); return q && quoteBox(q); }),
    h('dl', {}, row('What it is for', t.use), row('In production', t.prod), row('In the ContextTrace project', t.here), row('Not the same as', t.not)),
    t.heard && h('div', { class: 'heard' }, h('p', { class: 'say-it' }, `“${t.heard}”`), h('p', { html: `<b>Meaning:</b> ${richInline(t.means)}` })),
    where.length > 0 && h('p', { class: 'muted' }, 'You build it in ', where.slice(0, 3).map((s, i) => [i ? ', ' : '', h('a', { href: link(s) }, s.title), ` (${projectOf(s).title})`])));
}
document.addEventListener('click', (e) => { const b = e.target.closest('[data-term]'); if (b) { const t = terms.get(b.dataset.term); if (t) dock.show(termCard(t, { from: location.hash.split('/')[2] }), t.name); } });
// Finds every known term in a piece of text, longest names first.
let matcher;
export function findTerms(text) {
  matcher ??= (() => { const names = new Map(); for (const t of P.terms) for (const n of [t.name, ...t.also]) names.set(n.toLowerCase(), t.slug); const list = [...names.keys()].sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')); return { names, re: new RegExp(`(?<![\\w-])(${list.join('|')})(?:s|es)?(?![\\w-])`, 'gi') }; })();
  const found = [];
  let html = '', at = 0;
  for (const m of text.matchAll(matcher.re)) {
    const slug = matcher.names.get(m[1].toLowerCase());
    html += esc(text.slice(at, m.index)) + `<button class="term" data-term="${slug}">${esc(m[0])}</button>`; at = m.index + m[0].length;
    if (!found.includes(slug)) found.push(slug);
  }
  return { html: html + esc(text.slice(at)), found };
}
export function termsPage(main, slug) {
  const out = h('div', { class: 'decoded', 'aria-live': 'polite' });
  const box = h('textarea', { id: 'msg', rows: '3', oninput: () => decode() });
  box.value = 'We saw a retry storm after the rollback, p95 doubled, and the abstention rate went up. Is the reranker behind the feature flag idempotent?';
  const decode = () => { const { html, found } = findTerms(box.value); out.replaceChildren(h('p', { class: 'said', html }), h('dl', {}, found.map((s) => { const t = terms.get(s); return [h('dt', {}, h('button', { class: 'term', 'data-term': s }, t.name)), h('dd', { html: mdInline(linkTerms(t.what)) })]; }))); if (!found.length) out.append(h('p', { class: 'muted' }, 'No terms from the list in there yet.')); };
  const list = h('div', { class: 'termlist' });
  const q = h('input', { type: 'search', id: 'find', placeholder: 'idempotency, p95, cosine…', oninput: () => draw() });
  const draw = () => {
    const w = q.value.trim().toLowerCase(), met = store.get().met || {};
    const hit = (t) => !w || [t.name, ...t.also, t.what].some((s) => s.toLowerCase().includes(w));
    list.replaceChildren(...Object.entries(KINDS).map(([k, label]) => { const ts = P.terms.filter((t) => t.kind === k && hit(t)).sort((a, b) => a.name.localeCompare(b.name)); return ts.length ? h('section', {}, h('h2', {}, label), h('div', { class: 'chips' }, ts.map((t) => h('button', { class: `term chip${met[t.slug] ? ' met' : ''}`, 'data-term': t.slug }, t.name)))) : null; }).filter(Boolean));
    if (!list.children.length) list.append(h('p', { class: 'muted' }, 'Nothing matches that.'));
  };
  decode(); draw();
  main.replaceChildren(h('div', { class: 'page plain' }, h('header', {}, h('h1', {}, 'Terms')),
    h('section', { class: 'decoder' }, h('label', { for: 'msg' }, 'Paste a message from work, or anything you did not follow'), box, out),
    h('div', { class: 'row find' }, h('label', { for: 'find' }, `Find one of ${P.terms.length} terms`), q), list));
  const t = terms.get(slug);
  if (t) dock.show(termCard(t), t.name); else dock.clear();
}

// ---------- drawing what a demo shows ----------
const TONE = { good: 'good', bad: 'bad' };
export function drawBlocks(json) {
  const cap = (b) => b.title && h('p', { class: 'cap' }, b.title);
  return JSON.parse(json).map((b) => {
    if (b.kind === 'bars') return h('div', {}, cap(b), h('div', { class: 'bars' }, b.rows.flatMap(([n, v, t, tone]) => [h('span', { class: 'name' }, n), h('span', { class: 'track' }, h('i', { class: TONE[tone] || '', style: `width:${v * 100}%` })), h('span', { class: 'val' }, t)])));
    if (b.kind === 'table') return h('div', { class: 'scroll', tabindex: '0' }, cap(b), h('table', {}, h('thead', {}, h('tr', {}, b.head.map((c) => h('th', {}, c)))), h('tbody', {}, b.rows.map((r) => h('tr', {}, r.map((c) => h('td', {}, c)))))));
    if (b.kind === 'figures') return h('dl', { class: 'figures' }, b.rows.map(([k, v, tone]) => h('div', { class: TONE[tone] || '' }, h('dt', {}, k), h('dd', {}, v))));
    if (b.kind === 'say') return h('p', { class: `say ${TONE[b.tone] ? `verdict ${b.tone === 'good' ? 'fine' : 'bad'}` : ''}`, html: richInline(esc(b.text)) });
    if (b.kind === 'chunks') return h('div', {}, cap(b), h('ol', { class: 'pieces' }, b.items.map((c) => h('li', { class: TONE[c.tone] || '' }, h('span', {}, c.text), c.tag && h('small', {}, c.tag)))));
    if (b.kind === 'message') return h('div', { class: `msg ${TONE[b.tone] || ''}` }, h('b', {}, b.who), h('span', {}, b.text));
    if (b.kind === 'lanes') { const lanes = [...new Set(b.items.map((i) => i.lane))]; return h('div', { class: 'lanes' }, cap(b), lanes.map((l) => h('div', { class: 'lane' }, h('b', {}, l), h('div', {}, b.items.filter((i) => i.lane === l).map((i) => h('span', { class: TONE[i.tone] || '', style: `left:${(i.from / b.end) * 100}%;width:${((i.to - i.from) / b.end) * 100}%`, title: i.text }, i.text)))))); }
    if (b.kind === 'tokens') return h('div', {}, cap(b), h('div', { class: 'tokens' }, b.items.map((t, i) => h('span', { class: 'abcd'[i % 4] }, t))));
    if (b.kind === 'grid') return h('div', { class: 'scroll', tabindex: '0' }, cap(b), h('table', { class: 'heat' }, h('thead', {}, h('tr', {}, h('th', {}), b.cols.map((c) => h('th', {}, c)))), h('tbody', {}, b.rows.map((r, i) => h('tr', {}, h('th', {}, b.names[i]), r.map((v) => h('td', { style: `--v:${Math.round(Math.max(0, Math.min(1, v)) * 100)}%` }, v.toFixed(2))))))));
    if (b.kind === 'curve') { const all = b.lines.flatMap(([, ys]) => ys), top = Math.max(...all, 1e-9), low = Math.min(0, ...all), n = Math.max(...b.lines.map(([, ys]) => ys.length)); return h('div', {}, cap(b), h('div', { html: `<svg viewBox="-34 -8 348 138" class="curve" role="img" aria-label="${esc(b.title)}"><path d="M0 0V110H300" class="axis"/><text x="-4" y="6" text-anchor="end">${+top.toFixed(2)}</text><text x="-4" y="110" text-anchor="end">${+low.toFixed(2)}</text><text x="300" y="126" text-anchor="end">${esc(b.x)}</text>${b.lines.map(([, ys], i) => `<polyline class="v${'ab'[i % 2]}" points="${ys.map((y, k) => `${(k / Math.max(1, n - 1)) * 300},${110 - ((y - low) / (top - low)) * 110}`).join(' ')}"/>`).join('')}</svg>` }), b.lines.length > 1 && h('p', { class: 'key' }, b.lines.map(([name], i) => h('span', { class: 'ab'[i % 2] }, name)))); }
    if (b.kind === 'vectors') return h('div', { html: `<svg viewBox="-112 -112 224 128" class="plot" role="img" aria-label="Arrows from one point"><path d="M-108 0H108M0 -108V8" class="axis"/>${b.items.map(([n, x, y], i) => `<path d="M0 0L${x * 50} ${-y * 50}" class="v${'ab'[i % 2]}"/><circle cx="${x * 50}" cy="${-y * 50}" r="4" class="d${'ab'[i % 2]}"/><text x="${x * 50 + 7}" y="${-y * 50 - 5}">${esc(n)}</text>`).join('')}</svg>` });
    return null;
  });
}

function play(b, state) {
  const values = Object.fromEntries(b.controls.map((c) => [c.name, c.value]));
  const out = h('div', { class: 'result', 'aria-live': 'polite' }, h('p', { class: 'muted' }, 'Starting Python. The first time takes a few seconds.'));
  let turn = 0, timer;
  const go = async () => {
    const mine = ++turn, over = state.file ? { [state.file]: state.code() } : {};
    const code = `import json as _j\nglobals().update(_j.loads(${JSON.stringify(JSON.stringify(values))}))\n${b.code}`;
    const r = await runProject(code, { project: state.project, over, view: true, skip: () => mine !== turn || !out.isConnected });
    if (!r || mine !== turn) return;
    if (r.ok) out.replaceChildren(...drawBlocks(r.shown).filter(Boolean), state.passed() ? '' : h('p', { class: 'muted' }, `This runs on your unfinished ${state.file}. Fix it, and compare.`));
    else { const last = r.text.trim().split('\n').pop(); out.replaceChildren(h('p', { class: 'say' }, state.passed() ? 'This demo stopped: ' : `This runs on your ${state.file}, which is not finished yet: `, h('code', {}, last))); }
  };
  const field = (c) => {
    const id = `${b.key || ""}${b.title}-${c.name}`.replace(/\W+/g, '-');
    const set = (v) => { values[c.name] = v; clearTimeout(timer); timer = setTimeout(go, c.type === 'text' ? 250 : 60); };
    if (c.type === 'check') return h('label', { class: 'tick' }, h('input', { type: 'checkbox', checked: c.value, onchange: (e) => set(e.target.checked) }), c.label);
    if (c.type === 'range') { const o = h('output', { for: id }, c.value); return h('div', { class: 'ctl' }, h('label', { for: id }, c.label, o), h('input', { type: 'range', id, min: String(c.min), max: String(c.max), step: String(c.step), value: String(c.value), oninput: (e) => { o.textContent = e.target.value; set(Number(e.target.value)); } })); }
    if (c.type === 'pick') return h('fieldset', { class: 'ctl seg pick' }, h('legend', {}, c.label), h('div', {}, c.opts.map(([v, name]) => h('label', {}, h('input', { type: 'radio', name: id, checked: v === c.value, onchange: () => set(v) }), h('span', {}, name)))));
    if (c.type === 'select') return h('fieldset', { class: 'ctl seg' }, h('legend', {}, c.label), h('div', {}, c.list.map((v) => h('label', {}, h('input', { type: 'radio', name: id, value: v, checked: v === c.value, onchange: () => set(v) }), h('span', {}, v)))));
    return h('div', { class: 'ctl wide' }, h('label', { for: id }, c.label), h('input', { type: 'text', id, value: c.value, oninput: (e) => set(e.target.value) }));
  };
  state.plays.push(go);
  return h('section', { class: 'lab', 'aria-label': b.title }, h('h3', {}, b.title), b.look && h('p', { class: 'look', html: richInline(b.look) }), b.controls.length > 0 && h('div', { class: 'controls' }, b.controls.map(field)), out);
}

// ---------- choices that answer back ----------
// The order of the options never gives the answer away, and stays the same between visits.
const mark = (s) => [...s].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
export function choices(b, id, prompt, onPick) {
  if (id) b = { ...b, options: [...b.options].sort((x, y) => mark(x.text) - mark(y.text)) };
  const reply = h('p', { class: 'reply', role: 'status' });
  const buttons = b.options.map((o) => h('button', { class: 'option', html: mdInline(plainTerms(o.text)), onclick: () => pick(o) }));
  const pick = (o, quiet) => {
    buttons.forEach((x, i) => x.classList.toggle('picked', b.options[i] === o)); buttons.forEach((x, i) => { x.classList.toggle('right', b.options[i] === o && o.right); x.classList.toggle('wrong', b.options[i] === o && !o.right); });
    reply.innerHTML = richInline(o.reply);
    if (!quiet) { if (id) store.save((s) => { s.guesses[id] = o.text; }); onPick?.(o); }
  };
  const before = id && b.options.find((o) => o.text === store.get().guesses[id]);
  if (before) pick(before, true);
  return h('div', { class: 'choices' }, prompt, h('div', { class: 'options' }, buttons), reply);
}

// ---------- the editor, with notes tied to lines ----------
function buildBox(b, s, state, onPass) {
  const ed = editor(state.code(), 'python', s.file);
  const note = h('div', { class: 'linenote', 'aria-live': 'polite' }), gutter = h('div', { class: 'gutter' }), band = h('i', { class: 'band', hidden: true });
  ed.el.append(band, gutter);
  let shown = null;
  const lines = () => ed.value.split('\n');
  const notesAt = (i, all = lines()) => i < 0 ? [] : b.notes.filter((n) => all.findIndex((l) => l.includes(n.find)) === i);
  const show = (i) => { const ns = notesAt(i), n = ns.map((x) => x.find).join(); band.hidden = !n; if (!n) return; band.style.top = `${1 + i * 1.6}em`; gutter.querySelectorAll('button').forEach((x) => x.classList.toggle('on', Number(x.dataset.i) === i)); if (n !== shown) { shown = n; note.innerHTML = ns.map((x) => rich(x.text)).join(''); } };
  const first = () => { marks(); show(lines().findIndex((_, i) => notesAt(i).length)); if (!shown) note.textContent = 'The notes belong to lines of the starting code. “Start over” brings them back.'; };
  const marks = () => { const all = lines(); gutter.replaceChildren(...all.map((_, i) => { const n = notesAt(i, all).map((x) => x.find).join(); return n && h('button', { 'data-i': i, style: `top:${1 + i * 1.6}em`, 'aria-label': `Explain line ${i + 1}`, class: n === shown ? 'on' : '', onclick: () => { const at = lines().slice(0, i).join('\n').length + (i ? 1 : 0); ed.area.focus({ preventScroll: true }); ed.area.setSelectionRange(at, at); show(i); } }); }).filter(Boolean)); };
  const follow = () => show(ed.area.value.slice(0, ed.area.selectionStart).split('\n').length - 1);
  for (const ev of ['keyup', 'click', 'focus']) ed.area.addEventListener(ev, follow);
  ed.area.addEventListener('input', () => { state.draft = ed.value; store.save((st) => { st.drafts[s.slug] = ed.value; }); marks(); tell('edited'); });

  const out = h('div', { class: 'out', role: 'log', 'aria-label': 'Output', hidden: true }), status = h('span', { class: 'muted', role: 'status' }), extra = h('div', { hidden: true });
  const main = h('button', { class: 'primary', 'data-run': true });
  let mode, fails = 0;
  // One obvious action at a time: run, stop, or go on to the next step.
  const tell = (m) => { mode = m; main.textContent = m === 'busy' ? 'Stop' : m === 'passed' ? 'Next step' : m === 'failed' ? 'Run again' : 'Run my code'; main.dataset.mode = m; };
  const go = async () => {
    if (mode === 'busy') { stop(); return; }
    if (mode === 'passed') { onPass.next(); return; }
    tell('busy'); out.hidden = false; out.replaceChildren(); status.textContent = '';
    const code = ed.value;
    const r = await runProject(code, { project: s.project, over: { [s.file]: code }, checks: b.checks, helpers: b.helpers, onLine: (k, t) => out.append(h('div', { class: k }, t || ' ')), onState: (t) => { status.textContent = t; } });
    status.textContent = '';
    state.last = r;
    if (!r.ok) { out.append(h('div', { class: 'err' }, r.text)); fails++; tell('failed'); } else {
      const ok = r.results.every((c) => c.ok);
      out.append(h('ul', { class: 'checks' }, r.results.map((c, i) => h('li', { class: c.ok ? 'pass' : 'fail' }, h('b', {}, c.ok ? 'Pass' : 'Not yet'), ' ', c.label, c.why && h('code', {}, c.why), !c.ok && b.checks[i].tip && h('span', { class: 'tip', html: mdInline(b.checks[i].tip) })))));
      if (ok) { const first = !isBuilt(s); store.save((st) => { st.built[s.slug] = { code, at: Date.now() }; }); out.append(h('p', { class: 'gain' }, h('b', {}, first ? 'Built. ' : 'Still working. '), s.gives, '.')); tell('passed'); onPass.passed(first); } else { fails++; tell('failed'); }
    }
    help.hidden = mode === 'passed' || fails < 2;
    state.plays.forEach((f) => f());
  };
  main.addEventListener('click', go);
  const hint = h('button', { class: 'quiet', onclick: () => { extra.hidden = false; extra.replaceChildren(h('div', { class: 'pad', html: md(b.hint) })); } }, 'Hint');
  const answer = h('button', { class: 'quiet', onclick: () => { extra.hidden = false; const use = h('button', { class: 'quiet', onclick: () => { ed.value = b.solution; ed.area.dispatchEvent(new Event('input')); extra.hidden = true; ed.el.scrollIntoView({ block: 'nearest' }); } }, 'Put this in my editor'); extra.replaceChildren(h('pre', { class: 'code', tabindex: '0' }, h('code', { html: highlight(b.solution, 'python') })), h('div', { class: 'pad' }, use)); } }, 'Show one solution');
  const help = h('span', { hidden: true }, answer), stage = h('div');
  let film = null;
  const closeFilm = () => { film?.stop(); film = null; stage.replaceChildren(); watchBtn.focus({ preventScroll: true }); };
  const openFilm = () => { film?.stop(); film = watcher({ file: s.file, checks: b.checks, helpers: b.helpers, code: () => ed.value, onClose: closeFilm, ask: (code, onLine) => runProject(code, { project: s.project, over: { [s.file]: ed.value }, onLine: (k, t) => onLine(t) }) }); stage.replaceChildren(film.el); };
  const watchBtn = h('button', { class: 'quiet', onclick: () => { if (film) closeFilm(); else openFilm(); } }, 'Watch it run');
  state.watch = () => { openFilm(); stage.scrollIntoView({ block: 'center' }); };
  const reset = h('button', { class: 'quiet', onclick: () => { ed.value = b.starter; ed.area.dispatchEvent(new Event('input')); first(); } }, 'Start over');
  tell(isBuilt(s) && store.get().built[s.slug].code === ed.value ? 'passed' : 'ready');
  if (!isBuilt(s)) setTimeout(() => { help.hidden = false; }, 120000);
  first();
  return h('section', { class: 'snippet buildit' }, h('div', { class: 'pad task', html: rich(asList(b.task)) }), h('div', { class: 'bench' }, h('div', { class: 'codecol' }, h('figcaption', {}, h('span', { class: 'file' }, s.file)), ed.el), note), h('div', { class: 'row pad' }, main, status, watchBtn, hint, help, h('span', { class: 'grow' }), reset), stage, extra, out);
}

// ---------- your real repository ----------
async function repoBox(s, state) {
  const wrap = h('section', { class: 'repo' }, h('h2', {}, 'Take it to your repo'));
  const mineBtn = h('button', { class: 'quiet', onclick: () => copy(state.code(), mineBtn) }, `Copy my ${s.file}`);
  const file = s.repo || s.file;
  let r = null;
  try { r = await (await fetch(`/api/repo/${file}`)).json(); } catch { /* offline */ }
  const text = r?.text, [find, say] = (s.probe || '').split(' :: ');
  if (text != null && find) {
    const all = text.replace(/\r/g, '').split('\n'), at = all.findIndex((l) => new RegExp(find).test(l));
    if (at < 0) wrap.append(h('p', {}, h('b', { class: 'ok' }, 'Looks done. '), `The line this step is about is no longer in your ${file}.`));
    else wrap.append(h('p', { html: rich(say).replace(/^<p>|<\/p>\s*$/g, '') }), h('figure', { class: 'snippet' }, h('figcaption', {}, h('span', { class: 'file' }, `Your ${file}, line ${at + 1}`)), h('pre', { class: 'code peek', tabindex: '0', html: all.slice(Math.max(0, at - 3), at + 5).map((l, i) => `<span class="${i + Math.max(0, at - 3) === at ? 'hot' : ''}">${highlight(l, 'python') || ' '}</span>`).join('') })));
  } else if (r?.found && text == null) wrap.append(h('p', {}, `Your repo has no ${file} yet. This step is a good first version of it.`));
  else if (r?.found && text === '') wrap.append(h('p', {}, `Your ${file} exists and is empty. It was waiting for this.`));
  else if (r?.found) wrap.append(h('p', {}, `This belongs in your ${file}.`));
  else wrap.append(h('p', {}, `This belongs in ${file} in your own copy of ContextTrace.`));
  if (s.repodo) wrap.append(h('p', { html: rich(s.repodo).replace(/^<p>|<\/p>\s*$/g, '') }));
  const row = h('div', { class: 'row' }, mineBtn);
  if (s.try && text) {
    const res = h('div', { role: 'status' }), t = h('button', { class: 'quiet', onclick: async () => { t.disabled = true; const x = await runProject(text, { project: s.project, over: { [s.file]: text }, checks: state.checks, helpers: state.helpers }); t.disabled = false; res.replaceChildren(x.ok ? h('ul', { class: 'checks' }, x.results.map((c) => h('li', { class: c.ok ? 'pass' : 'fail' }, h('b', {}, c.ok ? 'Pass' : 'Not yet'), ' ', c.label))) : h('p', {}, x.text.split('\n').pop())); } }, `Run the checks on my real ${file}`);
    row.append(t); wrap.append(row, res);
  } else wrap.append(row);
  return wrap;
}

function deeper(s) {
  const items = refs(s.deep).map(({ slug, head }) => {
    const c = M.chapters.find((x) => x.slug === slug);
    const d = h('details', {}, h('summary', {}, head || c.title, h('small', {}, head ? c.title : 'The whole chapter')));
    d.addEventListener('toggle', async () => {
      if (!d.open || d.dataset.full) return;
      d.dataset.full = 1;
      const text = await body({ ...c, kind: 'c' });
      const part = head ? text.split(/^## /m).slice(1).find((t) => t.split('\n')[0].trim() === head) : null;
      d.append(part ? renderPage(part.slice(part.indexOf('\n')), `${slug}@${head}`).el : h('p', { class: 'pad' }, h('a', { href: `#/c/${slug}` }, `Open “${c.title}”`)), part ? h('p', {}, h('a', { href: `#/c/${slug}` }, `More in “${c.title}”`)) : '');
    });
    return d;
  });
  return items.length > 0 && h('section', { class: 'deeper' }, h('h2', {}, 'Why it works this way'), items);
}

// ---------- the step page ----------
export async function stepPage(main, x, text) {
  const s = steps.find((y) => y.slug === x.slug);
  store.save((st) => { st.lastStep = s.slug; });
  const blocks = parseStep(text), b = blocks.find((x) => x.kind === 'build');
  const state = { project: s.project, file: s.file, plays: [], draft: store.get().drafts[s.slug], last: null, checks: b.checks, helpers: b.helpers, code: () => state.draft ?? store.get().built[s.slug]?.code ?? b.starter, passed: () => isBuilt(s) };
  const pr = projectOf(s), i = pr.steps.indexOf(s), next = pr.steps[i + 1], stage = stagesOf(pr).find((g) => g.name === (s.stage || '')), home = `#/b/${pr.slug}`;
  const onward = h('nav', { class: 'turn', 'aria-label': 'Previous and next' });
  const drawTurn = () => onward.replaceChildren(i ? h('a', { href: link(pr.steps[i - 1]) }, h('small', {}, 'Back to'), pr.steps[i - 1].title) : h('span'), next ? h('a', { href: link(next) }, h('small', {}, isBuilt(s) ? 'Next' : 'Skip to'), next.title) : h('a', { href: `${home}/scratch` }, h('small', {}, 'Then'), 'Write it from an empty file'));
  drawTurn();
  const onPass = { next: () => { location.hash = next ? link(next) : `${home}/scratch`; }, passed: () => { drawTurn(); dock.refresh(); } };
  let n = 0, drawn = false;
  const el = h('div', { class: 'prose step' }, blocks.map((x) => {
    if (x.kind === 'md') { const now = !drawn; drawn = true; return [h('div', { class: 'talk', html: rich(x.text) }), now && drawings(places.step[s.slug]), now && stepQuote(s)]; }
    if (x.kind === 'predict') return choices(x, `${s.slug}?${n++}`, h('p', { class: 'ask', html: richInline(x.q) }));
    if (x.kind === 'work') return choices(x, `${s.slug}?${n++}`, h('div', { class: 'chat' }, h('p', { class: 'who' }, x.who), h('p', { class: 'bubble', html: richInline(x.text.replace(/^"|"$/g, '')) })));
    if (x.kind === 'play') return play(x, state);
    const now = !drawn; drawn = true;
    return [now && drawings(places.step[s.slug]), now && stepQuote(s), buildBox(x, s, state, onPass)];
  }));
  main.replaceChildren(h('article', { class: 'page steppage' }, h('header', {}, h('p', { class: 'where' }, h('a', { href: home }, pr.title), ` · ${stage.name ? `${stage.name} · ` : ''}${stage.steps.indexOf(s) + 1} of ${stage.steps.length}`), h('h1', {}, s.title)), fits(s), el, s.prod && h('section', { class: 'prod' }, h('h2', {}, 'In production'), h('div', { html: rich(s.prod) })), pr.slug === 'contexttrace' && await repoBox(s, state), teaser(s), cardsOf(s).length > 0 && deck(cardsOf(s), { title: cardsOf(s).length > 1 ? 'Words to keep' : 'A word to keep' }), deeper(s), further((l) => l.kind === 'project' && l.steps.includes(s.slug)), onward));
  dock.project(s);
  state.plays.forEach((f) => f());
  dock.sys.ask();
  return { get code() { return state.code(); }, get last() { return state.last; }, checks: b.checks, watch: () => state.watch() };
}

// ---------- the system, alive ----------
const NODES = [['When a document arrives', [['upload', 'Upload'], ['store', 'Store'], ['worker', 'Worker'], ['chunk', 'Chunk'], ['embed', 'Embed']]],
  ['When someone asks', [['guard', 'Permissions'], ['search', 'Search'], ['rerank', 'Rerank'], ['decide', 'Answer or abstain'], ['prompt', 'Prompt'], ['model', 'Model'], ['check', 'Check citations']]],
  ['Around it all', [['evaluate', 'Evaluate'], ['trace', 'Trace'], ['protect', 'Protect'], ['agent', 'Act'], ['release', 'Release']]]];
function systemView({ here, big } = {}) {
  const mineSteps = steps.filter((s) => s.project === 'contexttrace');
  const cell = {}, count = (id) => { const ss = mineSteps.filter((s) => s.node === id), d = ss.filter(isBuilt).length; return { ss, d, state: !d ? 'none' : d === ss.length ? 'full' : 'part' }; };
  const map = h('div', { class: 'map' }, NODES.map(([lane, ns]) => h('div', { class: 'lane-n' }, h('p', {}, lane), h('ol', {}, ns.map(([id, label]) => { const { ss, d, state } = count(id); const go = ss.find((s) => !isBuilt(s)) || ss[0]; return h('li', {}, cell[id] = h('a', { href: go ? link(go) : '#/', class: `node ${state}${id === here ? ' here' : ''}`, 'aria-label': `${label}, ${d} of ${ss.length} built` }, label, h('small', {}))); })))));
  const out = h('div', { class: 'reply-box', 'aria-live': 'polite' });
  const q = h('input', { type: 'text', id: big ? 'askbig' : 'askit', value: 'How early must I ask for vacation?' });
  const ask = async (e) => {
    e?.preventDefault(); send.disabled = true;
    if (!out.children.length) out.replaceChildren(h('p', { class: 'muted' }, 'Starting Python. The first time takes a few seconds.'));
    const r = await runProject(`import json, system\nprint("@@" + json.dumps(system.ask(json.loads(${JSON.stringify(JSON.stringify(q.value))}))))`, { project: 'contexttrace', onLine: (k, t) => { if (t.startsWith('@@')) got = JSON.parse(t.slice(2)); } });
    send.disabled = false;
    if (!got) { out.replaceChildren(h('p', { class: 'say' }, r?.text?.split('\n').pop() || 'Nothing came back.')); return; }
    const a = got; got = null;
    Object.values(cell).forEach((c) => { c.classList.remove('lit', 'broke'); c.lastChild.textContent = ''; });
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (const t of a.trace) { if (!cell[t.node]) continue; cell[t.node].classList.add(t.bad ? 'broke' : 'lit'); cell[t.node].lastChild.textContent = `${t.ms} ms`; if (!still) await new Promise((x) => setTimeout(x, 90)); }
    out.replaceChildren(h('p', { class: `ans ${a.state}` }, a.answer), a.sources.length > 0 && h('details', {}, h('summary', {}, a.state === 'answered' ? 'Sources and trace' : 'What it found, and why it stopped'), h('ol', { class: 'pieces' }, a.sources.map((s) => h('li', {}, h('span', {}, s.content), h('small', {}, `${s.id} · ${s.score}`)))), h('ul', { class: 'tr' }, a.trace.map((t) => h('li', {}, h('b', {}, t.node), ' ', t.note)))) || '');
  };
  let got = null;
  const send = h('button', { class: big ? 'primary' : 'quiet' }, 'Ask');
  const tries = h('div', { class: 'tries' }, ['What does error E-4012 mean?', 'What is the salary of the CEO?', 'How many days of parental leave do fathers get?'].map((t) => h('button', { type: 'button', class: 'quiet', onclick: () => { q.value = t; ask(); } }, t)));
  const mine = mineSteps.filter(isBuilt).length;
  return { el: h('div', { class: `system${big ? ' big' : ''}` }, h('p', { class: 'mine' }, h('b', {}, `${mine} of ${mineSteps.length}`), ' files are yours'), map, h('form', { onsubmit: ask }, h('label', { for: q.id }, 'Ask your ContextTrace'), h('div', { class: 'row' }, q, send)), big && tries, out), ask };
}

// ---------- a step as plain text, for downloads ----------
const plainTerms = (s) => s.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, slug, t) => t || inline(terms.get(slug)) || slug);
export const plainStep = (text) => plainTerms(parseStep(text).map((b) => {
  if (b.kind === 'md') return b.text;
  if (b.kind === 'play') return `**${b.title}** (interactive in Fieldbook)\n`;
  if (b.kind === 'predict' || b.kind === 'work') return `**${b.kind === 'work' ? `${b.who}:` : 'Think first.'}** ${b.q || b.text}\n\n${b.options.map((o) => `- ${o.right ? '**Best.** ' : ''}${o.text} ${o.reply}`).join('\n')}\n`;
  return `## Build it\n\n${b.task}\n\n\`\`\`python Start\n${b.starter}\n\`\`\`\n\n${b.notes.map((n) => `- \`${n.find}\`: ${n.text}`).join('\n')}\n\n\`\`\`python One solution\n${b.solution}\n\`\`\`\n`;
}).join('\n'));
export const plainGlossary = () => plainTerms(P.terms.map((t) => `## ${t.name}\n\n${t.what} ${t.use}\n\nAt work: “${t.heard}” ${t.means}\n`).join('\n'));

// A task that describes several functions reads better as one line for each.
const asList = (t) => { const p = t.trim().split(/(?<=[.:;]\)?) (?=`)/); return p.length > 2 && !/\n/.test(t.trim()) ? p.map((x) => `- ${x}`).join('\n') : t; };
// ---------- the project as one codebase ----------
const imports = (code) => [...code.matchAll(/^\s*(?:from|import) (\w+)/gm)].map((m) => m[1]);
// Which files each file needs, and which files need it, read from the import lines.
const graphs = new Map();
function graph(b) {
  if (graphs.has(b.slug)) return graphs.get(b.slug);
  const p = P.projects[b.slug], all = { ...p.lib, ...p.solutions }, names = Object.keys(all), uses = {}, usedBy = Object.fromEntries(names.map((n) => [n, []]));
  for (const n of names) { uses[n] = [...new Set(imports(all[n]))].map((m) => `${m}.py`).filter((f) => f !== n && f in all); for (const u of uses[n]) usedBy[u].push(n); }
  const g = { uses, usedBy }; graphs.set(b.slug, g); return g;
}
const stepFor = (b, file) => b.steps.find((s) => s.file === file);
function fileCard(b, file) {
  const s = stepFor(b, file), g = graph(b), yours = s && isBuilt(s), text = files(b.slug)[file];
  const list = (label, fs) => fs.length > 0 && h('p', { class: 'wires' }, label, ' ', fs.map((f) => fileButton(b, f)));
  const show = h('pre', { class: 'code', tabindex: '0' }, h('code', { html: highlight(text, 'python') }));
  const closed = s && !yours;
  return h('div', { class: 'filecard' }, h('h2', {}, file), h('p', { class: 'muted' }, !s ? 'Given to you. Part of the outside world.' : yours ? 'You wrote this.' : 'You have not written this yet.'),
    s && h('p', {}, `${s.gives}. `, h('a', { href: link(s) }, yours ? 'Open the step' : 'Write it')), list('Uses', g.uses[file]), list('Used by', g.usedBy[file]),
    closed ? h('details', {}, h('summary', {}, 'Show the finished file'), show) : show);
}
const fileButton = (b, f, here) => { const s = stepFor(b, f); return h('button', { class: `fname${!s ? ' given' : isBuilt(s) ? ' wrote' : ''}${f === here ? ' here' : ''}`, onclick: () => dock.show(fileCard(b, f), f), 'aria-current': f === here ? 'true' : null }, f); };
function codebase(b, here) {
  const given = Object.keys(P.projects[b.slug].lib), notes = milestones(b);
  return h('div', { class: 'tree' }, stagesOf(b).map((g) => h('section', { class: g.steps.some((s) => s.file === here) ? 'now' : '' }, g.name && h('h3', {}, g.name), g.name && notes[g.name] && g.steps.some((s) => s.file === here) && h('p', {}, `${notes[g.name]}.`), h('div', {}, [...new Set(g.steps.map((s) => s.file))].map((f) => fileButton(b, f, here))))),
    given.length > 0 && h('section', {}, h('h3', {}, 'Given to you'), h('div', {}, given.map((f) => fileButton(b, f, here)))));
}
const milestones = (b) => Object.fromEntries((b.milestones || '').split(' | ').filter(Boolean).map((x) => x.split(' :: ')));
// Where this file sits: what it is built on, and what will be built on it.
function fits(s) {
  const b = projectOf(s), g = graph(b), uses = g.uses[s.file] || [], by = g.usedBy[s.file] || [];
  if (!uses.length && !by.length) return '';
  const col = (label, fs, none) => h('div', {}, h('small', {}, label), h('div', {}, fs.length ? fs.map((f) => fileButton(b, f)) : h('span', { class: 'muted' }, none)));
  return h('section', { class: 'fits', 'aria-label': 'Where this file fits' }, col('Built on', uses, 'no other file'), h('div', { class: 'self' }, h('small', {}, 'You write'), h('b', {}, s.file)), col('Used later by', by, 'the outside'));
}
const CHECK = `"""Checks every file of this project:  python check.py   or   python check.py ledger.py"""
import json, sys
want, bad = sys.argv[1:], 0
for part in json.load(open("checks.json", encoding="utf-8")):
    if want and part["file"] not in want: continue
    space, results = {"__name__": "check"}, []
    try:
        exec(compile(open(part["file"], encoding="utf-8").read(), part["file"], "exec"), space)
        exec(part["helpers"], space)
    except Exception as e:
        print(f"-- {part['file']}: {type(e).__name__}: {e}"); bad += 1; continue
    for label, expr in part["checks"]:
        try: ok, why = bool(eval(expr, space)), ""
        except Exception as e: ok, why = False, f"  ({type(e).__name__}: {e})"
        results.append(ok)
        if not ok: print(f"   not yet: {part['file']}: {label}{why}"); bad += 1
    if all(results): print(f"ok {part['file']}")
sys.exit(1 if bad else 0)
`;
const wrapText = (t, n = 96) => t.replace(/\s+/g, ' ').trim().split(' ').reduce((ls, w) => { if ((ls.at(-1) + w).length > n) ls.push(''); ls[ls.length - 1] += `${w} `; return ls; }, ['']).map((l) => `# ${l.trim()}`).join('\n');
// A folder that runs outside the browser. empty: only the names and the tasks, to write by hand in your own editor.
export function projectFiles(b, empty = false) {
  const p = P.projects[b.slug], all = files(b.slug), out = {};
  for (const f of Object.keys(p.lib)) out[f] = all[f];
  for (const s of b.steps) out[s.file] = empty ? `# ${s.title}\n#\n${wrapText(plainTerms(p.parts[s.slug].task))}\n#\n# It must contain:\n${signatures(p.solutions[s.file]).map((l) => `#   ${l}`).join('\n')}\n` : all[s.file];
  if (Object.values(out).some((t) => imports(t).includes('view'))) out['view.py'] = P.lib['view.py'];
  out['checks.json'] = JSON.stringify(b.steps.map((s) => ({ file: s.file, helpers: p.parts[s.slug].helpers, checks: p.parts[s.slug].checks.map((c) => [c.label, c.expr]) })), null, 1);
  out['check.py'] = CHECK;
  const g = graph(b);
  out['README.md'] = `# ${b.title}\n\n${b.summary}\n\nNeeds Python 3.11 or newer${Object.values(out).some((t) => imports(t).includes('numpy')) ? ' and numpy' : ', nothing else'}.\n\n${b.run ? `    ${b.run}\n` : ''}    python check.py\n\n## The files\n${stagesOf(b).map((st) => `\n${st.name ? `### ${st.name}\n\n` : ''}${st.steps.map((s) => `- \`${s.file}\`: ${s.gives}.${g.uses[s.file].length ? ` Uses ${g.uses[s.file].join(', ')}.` : ''}`).join('\n')}\n`).join('')}`;
  return Object.fromEntries(Object.entries(out).map(([n, t]) => [`${b.slug}/${n}`, t]));
}
function wholeCode(b) {
  const get = (empty) => download(`${b.slug}${empty ? '-empty' : ''}.zip`, zip(projectFiles(b, empty)), 'application/zip');
  return h('section', { class: 'whole' }, h('h2', {}, 'The codebase'), codebase(b),
    h('div', { class: 'row' }, h('button', { class: 'quiet', onclick: () => get(false) }, 'Download the finished code'), h('button', { class: 'quiet', onclick: () => get(true) }, 'Download it empty, to write by hand')),
    h('p', { class: 'muted' }, `Runs on your computer with plain Python. ${b.run ? `“${b.run}” starts it, and “python check.py” tests` : '“python check.py” tests'} every file.`));
}

// ---------- a project beside the step, running on your files ----------
function demoOf(b, big) {
  const state = { project: b.slug, plays: [], passed: () => true }, demo = P.projects[b.slug].demo;
  return { el: demo && play({ ...demo, title: demo.title || b.title, key: big ? 'page' : 'dock' }, state), ask: () => state.plays.forEach((f) => f()) };
}
export function projectView(s) {
  const b = projectOf(s);
  if (b.slug === 'contexttrace') { const v = systemView({ here: s.node }); v.el.append(h('details', { class: 'allfiles' }, h('summary', {}, 'All the files'), codebase(b, s.file))); return v; }
  return { el: h('div', { class: 'system' }, h('p', { class: 'mine' }, h('b', {}, `${doneIn(b)} of ${b.steps.length}`), ' files are yours'), codebase(b, s.file)), ask() {} };
}

// ---------- the project page: what it teaches, part by part ----------
const partOf = (s) => P.projects[s.project].parts[s.slug];
function breakdown(b) {
  const seen = new Set();
  return h('ol', { class: 'break' }, stagesOf(b).flatMap((g) => [g.name && h('li', { class: 'stage-h' }, h('h3', {}, g.name), milestones(b)[g.name] && h('p', {}, `${milestones(b)[g.name]}.`)), ...g.steps.map((s) => {
    const fresh = partOf(s).terms.filter((t) => terms.has(t) && !seen.has(t)); fresh.forEach((t) => seen.add(t));
    return h('li', { class: isBuilt(s) ? 'done' : '' }, h('div', {}, h('a', { href: link(s) }, s.title), isBuilt(s) && h('span', { class: 'sr' }, ' (built)'), h('p', {}, s.gives)), h('div', { class: 't' }, fresh.map((t) => h('button', { class: 'term', 'data-term': t }, terms.get(t).name))));
  })]));
}
export function projectPage(main, x, text) {
  const b = builds.find((y) => y.slug === x.slug), open = openIn(b), n = doneIn(b), after = builds[builds.indexOf(b) + 1];
  const d = b.slug === 'contexttrace' ? systemView({ big: true }) : demoOf(b, true);
  const briefs = (b.brief || '').split(',').map((s) => M.projects.find((p) => p.slug === s.trim())).filter(Boolean);
  const won = store.get().scratch[b.slug]?.done;
  const cta = open ? h('a', { class: 'primary go', href: link(open) }, n ? `Continue: ${open.title}` : `Start: ${open.title}`) : h('a', { class: 'primary go', href: `#/b/${b.slug}/scratch` }, won ? 'Write it again from scratch' : 'Write it from an empty file');
  main.replaceChildren(h('article', { class: 'page project' },
    h('header', {}, h('p', { class: 'where' }, `${b.level} project · ${n ? `${n} of ` : ''}${b.steps.length} parts${n ? ' built' : ''}`), h('h1', {}, b.title), h('p', { class: 'lede' }, b.summary), cta),
    drawings(places.project[b.slug]), d.el, h('section', {}, h('h2', {}, b.milestones ? 'Build it stage by stage' : 'What it teaches'), breakdown(b)), projectReading(b), further((l) => l.kind === 'project' && l.slug === b.slug, 'Read and practise elsewhere'), wholeCode(b),
    h('div', { class: 'talk' }, parseStep(text).filter((k) => k.kind === 'md').map((k) => h('div', { html: rich(k.text) }))),
    termsOf(b.slug).length > 0 && deck(termsOf(b.slug), { title: 'Flashcards for this project' }),
    h('section', {}, h('h2', {}, 'Then prove it to yourself'), h('ul', {}, h('li', {}, h('a', { href: `#/b/${b.slug}/quiz` }, 'Take the quick quiz'), '. Questions from every lesson, mixed.'), h('li', {}, h('a', { href: `#/b/${b.slug}/scratch` }, 'Write it from an empty file'), won ? '. Done once already.' : '. You get the function names, and every check from the project.'),
      briefs.map((p) => h('li', {}, h('a', { href: `#/p/${p.slug}` }, p.title), `. ${p.summary}`)))),
    h('nav', { class: 'turn', 'aria-label': 'Previous and next' }, h('a', { href: '#/' }, h('small', {}, 'Back to'), 'All projects'), after && h('a', { href: `#/b/${after.slug}` }, h('small', {}, 'Next project'), after.title))));
  d.ask();
}

// ---------- the whole project from an empty file ----------
const ALL = (names) => Object.fromEntries(names.map((f) => [f, 'from whole import *\nfrom whole import __dict__ as _d\nglobals().update({k: v for k, v in _d.items() if not k.startswith("__")})\n']));
export async function scratchPage(main, x) {
  const b = builds.find((y) => y.slug === x.slug), groups = stagesOf(b), key = (g) => `${b.slug}${g.name ? `/${g.name}` : ''}`;
  let g = groups.find((y) => !store.get().scratch[key(y)]?.done) || groups[0];
  const live = { last: null, get code() { return ed.value; } };
  let ed;
  const host = h('div'), given = Object.entries(P.projects[b.slug].lib).filter(([n]) => n !== 'system.py');
  const draw = () => {
    const saved = () => store.get().scratch[key(g)] || {};
    ed = editor(saved().code || '', 'python', 'Your file');
    ed.area.addEventListener('input', () => store.save((s) => { s.scratch[key(g)] = { ...saved(), code: ed.value }; }));
    const out = h('div', { class: 'out', role: 'status', hidden: true });
    const rows = new Map(g.steps.map((s) => [s, h('li', {}, h('details', {}, h('summary', {}, signatures(P.projects[b.slug].solutions[s.file]).map((c) => h('code', {}, c))), h('div', { class: 'pad' }, h('div', { html: rich(partOf(s).task) }), h('a', { href: link(s) }, `See how you built it in “${s.title}”`))))]));
    const btn = h('button', { class: 'primary', onclick: async () => {
      if (btn.dataset.busy) { stop(); return; }
      btn.dataset.busy = 1; btn.textContent = 'Stop'; out.hidden = false; out.replaceChildren(h('p', { class: 'muted' }, 'Checking every part…'));
      const code = ed.value, list = []; let broken = '', good = 0;
      for (const s of g.steps) {
        const p = partOf(s), over = { ...ALL(g.steps.map((y) => y.file)), 'whole.py': code };
        const r = await runProject('import whole as _w\nglobals().update({k: v for k, v in vars(_w).items() if not k.startswith("__")})', { project: b.slug, over, checks: p.checks, helpers: p.helpers });
        if (!r.ok) { broken = r.text; break; }
        const fails = r.results.filter((c) => !c.ok); if (!fails.length) good++;
        rows.get(s).className = fails.length ? '' : 'done';
        list.push(h('li', { class: fails.length ? 'fail' : 'pass' }, h('b', {}, fails.length ? 'Not yet' : 'Pass'), ' ', s.title, fails.length > 0 && h('span', { class: 'tip' }, fails[0].label, fails[0].why && [': ', h('code', {}, fails[0].why)])));
      }
      delete btn.dataset.busy; btn.textContent = 'Check my file';
      live.last = { ok: false, text: broken || `${good} of ${g.steps.length} parts pass` };
      if (broken) { out.replaceChildren(h('div', { class: 'err' }, broken)); return; }
      out.replaceChildren(h('ul', { class: 'checks' }, list));
      if (good === g.steps.length) { store.save((s) => { s.scratch[key(g)] = { code, done: Date.now() }; if (groups.every((y) => s.scratch[key(y)]?.done)) s.scratch[b.slug] = { ...s.scratch[b.slug], done: Date.now() }; }); out.append(h('p', { class: 'gain' }, h('b', {}, 'You can build this. '), 'Every part works, written by you from nothing.')); }
    } }, 'Check my file');
    host.replaceChildren(groups.length > 1 ? h('fieldset', { class: 'ctl seg' }, h('legend', {}, 'One stage at a time'), h('div', {}, groups.map((y) => h('label', {}, h('input', { type: 'radio', name: 'stage', checked: y === g, onchange: () => { g = y; draw(); } }), h('span', {}, y.name))))) : '',
      h('h2', {}, 'What must be in it'), h('ul', { class: 'parts-need' }, [...rows.values()]),
      given.length ? h('h2', {}, 'Given to you') : '', h('ul', { class: 'parts-need' }, given.map(([n, c]) => h('li', {}, h('details', {}, h('summary', {}, h('code', {}, `import ${n.slice(0, -3)}`)), h('pre', { class: 'code', tabindex: '0' }, h('code', { html: highlight(c, 'python') })))))),
      h('section', { class: 'snippet buildit' }, h('figcaption', {}, h('span', { class: 'file' }, 'everything.py')), ed.el, h('div', { class: 'row pad' }, btn), out));
  };
  draw();
  main.replaceChildren(h('article', { class: 'page project scratch' }, h('header', {}, h('p', { class: 'where' }, h('a', { href: `#/b/${b.slug}` }, b.title)), h('h1', {}, 'Write it from an empty file'), h('p', { class: 'lede' }, 'Everything in one file, by hand. Open a line below if you forgot what it should do. Come back in a week and do it again: the second time tells you what stayed.')), host));
  return live;
}

// ---------- home and side list ----------
const stepRow = (s, cur) => h('li', { class: isBuilt(s) ? 'done' : '' }, h('a', { href: link(s), 'aria-current': s.slug === cur ? 'page' : null }, h('span', {}, s.title), isBuilt(s) && h('span', { class: 'sr' }, ' (built)')));
export function buildNav(nav, cur) {
  const at = steps.find((s) => s.slug === cur), top = nav.scrollTop;
  if (!at) { nav.replaceChildren(); return; }
  const b = projectOf(at), gs = stagesOf(b);
  nav.replaceChildren(h('a', { class: 'proj', href: `#/b/${b.slug}` }, b.title), h('div', { class: 'spine' }, gs.length > 1 ? gs.map((g) => h('details', { open: g.name === at.stage }, h('summary', {}, g.name, h('small', {}, `${g.steps.filter(isBuilt).length}/${g.steps.length}`)), h('ul', {}, g.steps.map((s) => stepRow(s, cur))))) : h('ul', {}, b.steps.map((s) => stepRow(s, cur)))));
  nav.scrollTop = top;
}
const LEVELS = [['Start here', 'Never programmed? Begin with this one. If you already write Python, skip it.'], ['Small', 'The pieces every AI system is made of. An evening or two each.'], ['Medium', 'Complete tools that people use at work.'], ['Large', 'Systems with real users, real money and real failures.'], ['Expert', 'What the teams behind the models and platforms do.']];
function thrown() {
  const out = h('div', { 'aria-live': 'polite' });
  const show = (i) => { const y = P.systems[i]; store.save((s) => { s.system = i; }); out.replaceChildren(h('p', { class: 'sys-what' }, y.what), h('ol', { class: 'partsline' }, y.parts.map((p) => { const b = builds.find((k) => k.slug === p.project); return h('li', { class: b && !openIn(b) ? 'done' : '' }, h('p', {}, h('b', {}, p.part), ` ${p.does}`), h('p', { class: 'names' }, `You will see: ${p.names}. `, b && h('a', { href: `#/b/${b.slug}` }, b.title))); }))); };
  const at = P.systems[store.get().system] ? store.get().system : 0;
  show(at);
  return h('section', { class: 'thrown' }, h('h2', {}, 'Take a real system apart'), h('fieldset', { class: 'seg' }, h('legend', { class: 'sr' }, 'System'), h('div', {}, P.systems.map((y, i) => h('label', {}, h('input', { type: 'radio', name: 'system', checked: i === at, onchange: () => show(i) }), h('span', {}, y.name))))), out);
}
function askBox() {
  const q = h('input', { type: 'text', id: 'askhome', placeholder: 'What is the difference between RAG and fine-tuning?' });
  return h('form', { class: 'askbox', onsubmit: (e) => { e.preventDefault(); openTutor(q.value || q.placeholder); q.value = ''; } }, h('label', { for: 'askhome' }, 'Heard a word you do not know? Ask.'), h('div', { class: 'row' }, q, h('button', { class: 'quiet' }, 'Show me')));
}
export function home(main) {
  const next = nextStep(), n = steps.filter(isBuilt).length, b = next && projectOf(next);
  main.replaceChildren(h('div', { class: 'home' },
    h('section', { class: 'start' }, h('div', {}, h('h1', {}, 'Learn AI engineering by building it'),
      h('p', {}, n && next ? `${b.title}: ${next.gives.charAt(0).toLowerCase()}${next.gives.slice(1)}.` : next ? `${builds.length} projects, from your first program to a platform for many customers. Each one is a complete program. You write its files one by one, learn what every part is called, and end with something that really runs.` : 'Every project is built. Now write one from an empty file.'),
      n || !next || store.get().lastStep ? next && h('a', { class: 'primary go', href: link(next) }, `Continue: ${next.title}`) : h('div', { class: 'begin' }, h('a', { class: 'primary go', href: '#/b/first-program' }, 'I have never programmed'), h('a', { class: 'second go', href: '#/b/tokenizer' }, 'I know some Python'))), askBox()),
    n === 0 && drawings(places.home), h('div', { class: 'ladder' }, LEVELS.map(([name, say]) => h('section', {}, h('h2', {}, name), h('p', {}, say), h('ul', {}, builds.filter((x) => x.level === name).map((x) => { const d = doneIn(x), all = x.steps.length; return h('li', { class: d === all ? 'done' : '' }, h('a', { href: `#/b/${x.slug}` }, h('b', {}, x.title), h('span', {}, x.teaches), h('small', {}, d === all ? 'Built' : d ? `${d} of ${all}` : `${all} parts`))); }))))), thrown()));
}
