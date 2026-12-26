// A zip without compression: enough to hand over a folder of text files.
const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
export function zip(files) {
  const enc = new TextEncoder(), parts = [], dir = [];
  let at = 0;
  const num = (...xs) => { const b = new Uint8Array(xs.reduce((s, [, n]) => s + n, 0)), v = new DataView(b.buffer); let i = 0; for (const [x, n] of xs) { if (n === 2) v.setUint16(i, x, true); else v.setUint32(i, x, true); i += n; } return b; };
  for (const [name, text] of Object.entries(files)) {
    const n = enc.encode(name), d = enc.encode(text);
    let c = 0xffffffff; for (const x of d) c = CRC[(c ^ x) & 255] ^ (c >>> 8);
    const meta = [[20, 2], [0x800, 2], [0, 2], [0, 2], [33, 2], [(c ^ 0xffffffff) >>> 0, 4], [d.length, 4], [d.length, 4], [n.length, 2], [0, 2]];
    parts.push(num([0x04034b50, 4], ...meta), n, d);
    dir.push(num([0x02014b50, 4], [20, 2], ...meta, [0, 2], [0, 2], [0, 2], [0, 4], [at, 4]), n);
    at += 30 + n.length + d.length;
  }
  const size = dir.reduce((s, x) => s + x.length, 0), count = dir.length / 2;
  return new Blob([...parts, ...dir, num([0x06054b50, 4], [0, 2], [0, 2], [count, 2], [count, 2], [size, 4], [at, 4], [0, 2])], { type: 'application/zip' });
}
export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(Infinity).filter((x) => x != null && x !== false));
  return el;
}
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const KEY = 'almanac', LEGACY_KEY = 'fieldbook';
const OBJ_KEYS = ['built', 'drafts', 'scratch', 'guesses', 'read', 'stages', 'cards', 'solved', 'notes', 'met', 'know'];
const ARR_KEYS = ['snippets', 'pins'];
const isPlain = (x) => Boolean(x) && typeof x === 'object' && !Array.isArray(x);
const blank = () => ({ built: {}, drafts: {}, scratch: {}, guesses: {}, read: {}, stages: {}, cards: {}, solved: {}, notes: {}, snippets: [], pins: [], last: null });
export function sanitizeState(raw) {
  const out = blank();
  if (!isPlain(raw)) return out;
  for (const k of OBJ_KEYS) if (isPlain(raw[k])) out[k] = { ...raw[k] };
  for (const k of ARR_KEYS) if (Array.isArray(raw[k])) out[k] = raw[k].filter((x) => isPlain(x));
  if (typeof raw.last === 'string' || raw.last === null) out.last = raw.last;
  if (typeof raw.lastStep === 'string') out.lastStep = raw.lastStep;
  if (typeof raw.theme === 'string' && ['', 'light', 'dark'].includes(raw.theme)) out.theme = raw.theme;
  if (typeof raw.system === 'number' && Number.isInteger(raw.system)) out.system = raw.system;
  return out;
}
let state;
try { state = sanitizeState(JSON.parse(typeof localStorage !== 'undefined' ? (localStorage.getItem(KEY) || localStorage.getItem(LEGACY_KEY) || '{}') : '{}')); } catch { state = blank(); }
export const store = {
  get: () => state,
  save(fn) { fn(state); try { if (typeof localStorage !== 'undefined') localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* quota or private mode */ } if (typeof dispatchEvent === 'function') dispatchEvent(new Event('progress')); },
  replace(next) { state = sanitizeState(next); this.save(() => {}); },
};

export function download(name, text, type = 'text/plain') {
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export async function copy(text, button) {
  const old = button.textContent;
  try { await navigator.clipboard.writeText(text); button.textContent = 'Copied'; } catch { button.textContent = 'Copy failed'; }
  setTimeout(() => { button.textContent = old; }, 1400);
}

const STOP = new Set('a an and are as at be been but by can do does for from get has have how if in into is it its just more most not of on one or our out so than that the their them then there these they this to up use used using was we what when which who why will with you your'.split(' '));
export const words = (s) => (s.toLowerCase().match(/[a-z0-9][a-z0-9+#-]*/g) || []).filter((w) => w.length > 1 && !STOP.has(w)).map((w) => (w.length > 4 ? w.replace(/(ings?|ed|es|s)$/, '') : w));

// BM25, the same ranking function chapter 19 teaches.
export class Index {
  constructor(docs, text = (d) => d.text) {
    this.docs = docs;
    this.tf = docs.map((d) => { const m = new Map(); for (const w of words(text(d))) m.set(w, (m.get(w) || 0) + 1); return m; });
    this.len = this.tf.map((m) => [...m.values()].reduce((a, b) => a + b, 0));
    this.avg = (this.len.reduce((a, b) => a + b, 0) / (docs.length || 1)) || 1;
    this.df = new Map();
    for (const m of this.tf) for (const w of m.keys()) this.df.set(w, (this.df.get(w) || 0) + 1);
  }
  search(query, k = 10, boost = () => 1) {
    const q = [...new Set(words(query))];
    const n = this.docs.length;
    return this.docs.map((doc, i) => {
      let score = 0, matched = 0;
      for (const w of q) {
        const f = this.tf[i].get(w);
        if (!f) continue;
        matched++;
        const df = this.df.get(w);
        score += Math.log(1 + (n - df + 0.5) / (df + 0.5)) * (f * 2.2) / (f + 1.2 * (0.25 + 0.75 * this.len[i] / this.avg));
      }
      return { doc, score: score * boost(doc), matched };
    }).filter((r) => r.score > 0).sort((a, b) => b.score - a.score).slice(0, k);
  }
}
