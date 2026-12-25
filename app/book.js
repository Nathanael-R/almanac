// Your own copy of a book: read in this browser, kept in this browser, matched to what you are studying.
import { h, store, Index, words } from '/util.js';

const open = () => new Promise((ok, no) => {
  const r = indexedDB.open('fieldbook', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('books', { keyPath: 'id' });
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
async function tx(mode, fn) {
  const db = await open();
  return new Promise((ok, no) => {
    const t = db.transaction('books', mode);
    const req = fn(t.objectStore('books'));
    t.oncomplete = () => { db.close(); ok(req.result); };
    t.onerror = () => { db.close(); no(t.error); };
  });
}
const plain = (t) => t.replace(/\s*\([^)]*epub[^)]*\)/i, '').trim();
let shelf = null;
export async function books() { shelf ??= (await tx('readonly', (s) => s.getAll())).map((b) => ({ ...b, title: plain(b.title), index: new Index(b.passages) })); return shelf; }
export async function removeBook(id) { await tx('readwrite', (s) => s.delete(id)); shelf = null; }

const clean = (s) => s.replace(/\u00ad/g, '').replace(/(\w)-\s*\n\s*([a-z])/g, '$1$2').replace(/\s+/g, ' ').replace(/ ([,;.)])(?=\s|$)/g, '$1').trim();
const SHORT = /(?:^|[\s("“])(?:e\.g|i\.e|etc|vs|cf|al|Dr|Mr|Ms|Mrs|St|No|Fig|[A-Z])\.$/;
const sentences = (s) => {
  const out = [];
  let cur = '';
  for (const part of s.split(/(?<=[.!?]["”’)]*)\s+/)) {
    cur = cur ? `${cur} ${part}` : part;
    if (!SHORT.test(cur)) { out.push(cur); cur = ''; }
  }
  if (cur) out.push(cur);
  return out;
};

export function passagesFrom(pages) {
  const out = [];
  for (const { label, text } of pages) {
    let cur = [], n = 0;
    const push = () => { if (n >= 18) out.push({ page: label, text: cur.join(' ') }); cur = []; n = 0; };
    for (const s of sentences(clean(text))) {
      cur.push(s);
      n += s.split(' ').length;
      if (n >= 90) push();
    }
    push();
  }
  return out;
}

async function readPdf(buf, onStep) {
  const pdfjs = await import('/vendor/pdfjs/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = '/vendor/pdfjs/pdf.worker.min.mjs';
  const doc = await pdfjs.getDocument({ data: buf }).promise;
  const labels = await doc.getPageLabels();
  const meta = await doc.getMetadata().catch(() => null);
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const { items } = await page.getTextContent();
    const height = page.view[3] - page.view[1];
    // Skip running headers and footers, which would otherwise end up inside quotes.
    const text = items.filter((t) => t.str !== undefined && (t.transform[5] > height * 0.065 && t.transform[5] < height * 0.945)).map((t) => t.str + (t.hasEOL ? '\n' : '')).join('');
    pages.push({ label: labels?.[i - 1] || String(i), text });
    page.cleanup();
    if (i % 10 === 0) onStep(`Reading page ${i} of ${doc.numPages}`);
  }
  await doc.loadingTask.destroy();
  return { title: meta?.info?.Title, pages, paged: true };
}

export async function unzip(buf) {
  const v = new DataView(buf), files = new Map();
  let e = buf.byteLength - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('This file is not a valid EPUB.');
  let p = v.getUint32(e + 16, true);
  for (let n = v.getUint16(e + 10, true); n > 0; n--) {
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), at = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(new Uint8Array(buf, p + 46, nl));
    files.set(name, async () => {
      const start = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true);
      const data = new Blob([new Uint8Array(buf, start, size)]);
      return method === 0 ? data.text() : new Response(data.stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    });
    p += 46 + nl + xl + cl;
  }
  return files;
}
async function readEpub(buf, onStep) {
  const files = await unzip(buf);
  if (files.has('META-INF/encryption.xml') && files.has('META-INF/rights.xml')) throw new Error('This EPUB is copy-protected, so its text cannot be read. Try a PDF or a DRM-free copy.');
  const xml = (s, t = 'application/xml') => new DOMParser().parseFromString(s, t);
  const container = files.get('META-INF/container.xml');
  if (!container) throw new Error('This file is not a valid EPUB.');
  const opfPath = xml(await container()).querySelector('rootfile')?.getAttribute('full-path');
  const opfFile = opfPath && (files.get(opfPath) || files.get(decodeURIComponent(opfPath)));
  if (!opfFile) throw new Error('This file is not a valid EPUB.');
  const opf = xml(await opfFile());
  const base = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/') + 1) : '';
  const items = new Map([...opf.getElementsByTagNameNS('*', 'item')].map((i) => [i.getAttribute('id'), i.getAttribute('href')]));
  const pages = [];
  for (const ref of opf.getElementsByTagNameNS('*', 'itemref')) {
    const href = items.get(ref.getAttribute('idref'));
    if (!href) continue;
    const resolved = new URL(href, `http://x/${base}`).pathname.slice(1);
    const file = files.get(resolved) || files.get(decodeURIComponent(resolved));
    if (!file) continue;
    const doc = xml(await file(), 'text/html');
    if (doc.querySelector('nav,[data-type="index"],[data-type="toc"],[data-type="copyright-page"],[data-type="titlepage"]')) continue;
    doc.querySelectorAll('[data-type="footnotes"],sup,script,style').forEach((x) => x.remove());
    const tidy = (el) => el?.textContent.replace(/\s+/g, ' ').trim() || '';
    const chapter = (tidy(doc.querySelector('h1')) || tidy(doc.querySelector('title')) || 'Untitled').replace(/^(Chapter \d+)\. .*/, '$1');
    let label = chapter, text = '';
    for (const el of doc.querySelectorAll('h1,h2,h3,p,li')) {
      if (/^H[123]$/.test(el.tagName)) { if (text) pages.push({ label, text }); text = ''; const t = tidy(el); label = t.startsWith(chapter) ? chapter : `${chapter} › ${t}`; } else if (!(el.tagName === 'LI' && el.querySelector('p'))) text += el.textContent + '\n';
    }
    if (text) pages.push({ label, text });
    onStep(`Reading “${label.slice(0, 50)}”`);
  }
  return { title: opf.getElementsByTagNameNS('*', 'title')[0]?.textContent, pages, paged: false };
}

export async function importBook(file, onStep) {
  const ext = file.name.split('.').pop().toLowerCase();
  const buf = await file.arrayBuffer();
  onStep('Opening the file');
  let r;
  if (ext === 'pdf') r = await readPdf(buf, onStep);
  else if (ext === 'epub') r = await readEpub(buf, onStep);
  else if (['txt', 'md'].includes(ext)) r = { pages: new TextDecoder().decode(buf).split(/\n(?=#{1,3} )|\f/).map((t, i) => ({ label: t.match(/^#{1,3} (.+)/)?.[1] || `Part ${i + 1}`, text: t.replace(/^#{1,3} .+/, '') })), paged: false };
  else throw new Error('Use a PDF, EPUB, TXT or Markdown file.');
  const passages = passagesFrom(r.pages);
  if (passages.length < 5) throw new Error('Almost no text was found. If this is a scanned PDF, it needs OCR first.');
  const name = file.name.replace(/\.[^.]+$/, '');
  const title = r.title && r.title.length > 3 && !/untitled|\.indd|microsoft word/i.test(r.title) ? r.title : name;
  const book = { id: `${name}-${file.size}`, title: plain(title), paged: r.paged, passages, pages: r.pages.length, added: Date.now() };
  await tx('readwrite', (s) => s.put(book));
  shelf = null;
  return book;
}

// How much of the topic, weighted by how rare each word is in the book, a piece of text covers.
function cover(index, text, topic) {
  const has = new Set(words(text)), n = index.docs.length;
  let hit = 0;
  for (const w of new Set(words(topic))) if (has.has(w)) hit += Math.log(1 + n / (1 + (index.df.get(w) || 0)));
  return hit;
}
// The one or two sentences in a passage that best match the topic and still make sense on their own.
function excerpt(index, text, topic, query, must) {
  const s = sentences(text), alone = (w) => /^[“"(]?[A-Z0-9]/.test(w) && !/[?:]$|: [A-Z][a-z]+ [a-z]+ [a-z]+ [a-z]+|\b(Figure|Table|Example|Equation|Chapter) \d|^(This|These|That|Those|It|They|He|She|However|Moreover|But|And|Second|Third|Also|Note that)\b/.test(w);
  let best = null;
  s.forEach((_, i) => [1, 2].forEach((size) => {
    const w = s.slice(i, i + size).join(' '), n = w.split(' ').length;
    if (i + size > s.length || n < 10 || n > 70 || !alone(w) || (must && !must.test(w))) return;
    const score = (cover(index, w, topic) + 0.35 * cover(index, w, query)) / (1 + n / 60);
    if (!best || score > best.score) best = { text: w, score };
  }));
  return best;
}
// "6:275-300; 10:463" means chapter 6 pages 275 to 300, and chapter 10 page 463.
export const parseRefs = (s = '') => s.split(';').filter(Boolean).map((r) => { const [ch, p] = r.trim().split(':'); const [a, b] = p.split('-').map(Number); return { ch: Number(ch), from: a, to: b || a }; });
const inRange = (label, refs, paged) => refs.some((r) => (paged ? Number(label) >= r.from && Number(label) <= r.to : new RegExp(`^Chapter ${r.ch}\\b`).test(label)));

// topic: the words that must be present for a quote to count (heading and chapter terms). query: wider context for ranking.
export async function quotesFor(topic, query, { refs = [], used = new Set(), least = 12 } = {}) {
  let top = null;
  for (const b of await books()) {
    for (const r of b.index.search(`${topic} ${query}`, 15, (d) => (inRange(d.page, refs, b.paged) ? 1.6 : 1))) {
      if (used.has(r.doc)) continue;
      const e = excerpt(b.index, r.doc.text, topic, query);
      if (!e) continue;
      const score = e.score * (inRange(r.doc.page, refs, b.paged) ? 1.3 : 1);
      if (score >= least && (!top || score > top.score)) top = { score, text: e.text, doc: r.doc, book: b };
    }
  }
  if (!top) return null;
  used.add(top.doc);
  return { score: top.score, text: top.text, full: top.doc.text, book: top.book.title, where: top.book.paged ? `page ${top.doc.page}` : top.doc.page };
}

// ---------- the book inside the lessons ----------
const phrase = (names) => new RegExp(`(?<![\\w-])(${names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[- ]/g, '[- ]')).join('|')})(s|es)?(?![\\w-])`, 'i');
// The best passage that really names one of these terms. No match is better than a loose one.
export async function namedQuote(names, topic, query, refs = [], used = new Set(), least = 14) {
  if (!names.length) return null;
  const must = phrase(names); let top = null;
  for (const b of await books()) for (const r of b.index.search(`${names.join(' ')} ${topic} ${query}`, 60, (d) => (inRange(d.page, refs, b.paged) ? 1.5 : 1))) {
    if (used.has(r.doc) || !must.test(r.doc.text) || /^(Preface|Epilogue|Praise)/.test(r.doc.page)) continue;
    const e = excerpt(b.index, r.doc.text, `${names.join(' ')} ${topic}`, query, must);
    if (!e) continue;
    const score = e.score * (inRange(r.doc.page, refs, b.paged) ? 1.4 : 1) + (must.test(r.doc.page) ? 6 : 0);
    if (score >= least && (!top || score > top.score)) top = { score, text: e.text, doc: r.doc, book: b };
  }
  if (!top) return null;
  return { score: top.score, doc: top.doc, text: top.text, full: top.doc.text, book: top.book.title, where: top.book.paged ? `page ${top.doc.page}` : top.doc.page };
}
// One passage per topic, and no passage twice: each goes to the topic it fits best.
export async function shareOut(topics) {
  const used = new Set(), got = new Map();
  let left = [...topics];
  while (left.length) {
    const found = [];
    for (const [key, t] of left) { const q = await namedQuote(t.names, t.topic, t.query, t.refs, used); if (q) found.push([key, t, q]); }
    found.sort((a, b) => b[2].score - a[2].score);
    left = [];
    for (const [key, t, q] of found) { if (used.has(q.doc)) left.push([key, t]); else { used.add(q.doc); got.set(key, q); } }
  }
  return got;
}
// ---------- lessons joined to sections by hand ----------
const flat = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
// The hand-made map fits an EPUB of "AI Engineering", whose passages carry their section names.
const known = (b) => !b.paged && /ai engineering/i.test(b.title);
export async function sectionOf(e) {
  for (const b of (await books()).filter(known)) {
    b.sections ??= b.passages.reduce((m, p) => m.set(p.page, [...(m.get(p.page) || []), p]), new Map());
    const inCh = [...b.sections.keys()].filter((l) => l.startsWith(`Chapter ${e.ch} › `)), name = (l) => flat(l.split(' › ').slice(1).join(' ')), want = flat(e.head);
    const label = inCh.find((l) => name(l) === want) || inCh.find((l) => name(l).startsWith(want));
    if (label) return { book: b, label, docs: b.sections.get(label) };
  }
  return null;
}
export async function mappedQuote(e, used = new Set()) {
  const s = await sectionOf(e);
  if (!s) return null;
  let top = null;
  // "=Some words" in the map names the sentence itself.
  if (e.words[0] === '=') for (const d of s.docs) { const hit = sentences(d.text).find((x) => flat(x).startsWith(flat(e.words))); if (hit) { top = { text: hit, doc: d }; break; } }
  if (!top) for (const d of s.docs) { const x = !used.has(d) && excerpt(s.book.index, d.text, e.words, s.label); if (x && (!top || x.score > top.score)) top = { ...x, doc: d }; }
  if (top) used.add(top.doc);
  return { text: top?.text, why: e.why, book: s.book.title, where: s.label.replace(' › ', ', '), section: s.docs.map((d) => d.text) };
}
const others = async () => (await books()).some((b) => !known(b));
export async function termQuote(t, map) {
  const q = map.terms[t.slug] && await mappedQuote(map.terms[t.slug]);
  if (q?.text) return q;
  return (await others()) ? namedQuote([t.name, ...t.also], '', `${t.what} ${t.use || ''}`.replace(/\[\[|\]\]/g, '')) : null;
}
// Which sections a group of lessons draws on, in the order of the lessons.
export async function sectionsOf(steps, map) {
  const out = new Map();
  for (const s of steps) { const e = map.steps[s.slug], x = e && await sectionOf(e); if (x) { if (!out.has(x.label)) out.set(x.label, { ...x, steps: [] }); out.get(x.label).steps.push(s); } }
  return [...out.values()];
}
export function sectionItem(s, name = s.label.replace(' › ', ': ')) {
  const body = h('div', { class: 'reading' }), d = h('details', {}, h('summary', {}, name), body);
  d.addEventListener('toggle', () => { if (d.open && !body.children.length) body.append(...s.docs.map((x) => h('p', {}, x.text))); });
  return h('li', {}, d, h('p', { class: 'for' }, 'For ', s.steps.map((x, i) => [i ? ', ' : '', h('a', { href: `#/s/${x.slug}` }, x.title)])));
}
export function quoteBox(q) {
  const text = q.text && h('blockquote', {}, q.text);
  const whole = q.section && h('div', { class: 'reading', hidden: true });
  const more = q.section ? h('button', { class: 'quiet', 'aria-expanded': 'false', onclick: () => { if (!whole.children.length) whole.append(...q.section.map((t) => h('p', {}, t))); whole.hidden = !whole.hidden; more.textContent = whole.hidden ? 'Read the section' : 'Close the section'; more.setAttribute('aria-expanded', String(!whole.hidden)); } }, 'Read the section') : q.full !== q.text && h('button', { class: 'quiet', onclick: () => { const long = text.textContent === q.full; text.textContent = long ? q.text : q.full; more.textContent = long ? 'More' : 'Less'; } }, 'More');
  const pinned = () => store.get().pins.some((p) => p.text === q.text);
  const pin = q.text && h('button', { class: 'quiet', onclick: () => { store.save((s) => { s.pins = pinned() ? s.pins.filter((p) => p.text !== q.text) : [...s.pins, { text: q.text, full: q.full || q.text, book: q.book, where: q.where, at: Date.now() }]; }); pin.textContent = pinned() ? 'Saved' : 'Save'; } }, pinned() ? 'Saved' : 'Save');
  return h('aside', { class: 'quote' }, h('p', { class: 'kind' }, 'From your book'), q.why && h('p', { class: 'why' }, q.why), text, h('footer', {}, h('cite', {}, `${q.book}, ${q.where}`), h('span', {}, more, pin)), whole);
}
