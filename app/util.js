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
// Scroll behaviour that respects the reduced-motion setting.
export const glide = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');
// One line-icon set for the whole app. side: '' before text, 'end' after text, 'solo' alone.
const ICONS = {
  home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M9 21v-8h6v8"/>',
  folder: '<path d="M3 6a2 2 0 0 1 2-2h4l2 3h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  book: '<path d="M12 7v14"/><path d="M12 7a4 4 0 0 0-4-4H2v15h7a3 3 0 0 1 3 3 3 3 0 0 1 3-3h7V3h-6a4 4 0 0 0-4 4"/>',
  map: '<path d="m9 4-6 3v13l6-3 6 3 6-3V4l-6 3z"/><path d="M9 4v13M15 7v13"/>',
  chat: '<path d="M21 12a8 8 0 0 1-8 8H4l2-3.5A8 8 0 1 1 21 12"/>',
  library: '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>',
  terminal: '<path d="m5 7 5 5-5 5M13 18h6"/>',
  tag: '<path d="M3 3h9l9 9-9 9-9-9z"/><path d="M7.5 7.5h.01"/>',
  repeat: '<path d="m17 2 4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
  hint: '<path d="M9 18h6M10 21h4"/><path d="M8.5 14.5a6 6 0 1 1 7 0c-.6.5-1 1.2-1 2h-5c0-.8-.4-1.5-1-2"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7"/><circle cx="12" cy="12" r="3"/>',
  reset: '<path d="M3 4v6h6"/><path d="M3.5 10A9 9 0 1 1 3 13"/>',
  play: '<path d="m7 4 13 8-13 8z"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="1"/>',
  list: '<path d="M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  left: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  right: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
  code: '<path d="m8 7-5 5 5 5M16 7l5 5-5 5"/>',
  diagram: '<rect x="3" y="3" width="7" height="6" rx="1"/><rect x="14" y="15" width="7" height="6" rx="1"/><path d="M6.5 9v9H14"/>',
  server: '<rect x="3" y="4" width="18" height="7" rx="1.5"/><rect x="3" y="13" width="18" height="7" rx="1.5"/><path d="M7 7.5h.01M7 16.5h.01"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  circle: '<circle cx="12" cy="12" r="7"/>',
  alert: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/>',
  print: '<path d="M7 9V3h10v6M7 17H4a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-3"/><rect x="7" y="14" width="10" height="7"/>',
  bookmark: '<path d="M6 3h12v18l-6-4-6 4z"/>',
  offline: '<path d="M3 3l18 18M8.5 16a5 5 0 0 1 7 0M5 12.5a10 10 0 0 1 4-2.3M15 10.3a10 10 0 0 1 4 2.2M12 20h.01"/>',
  file: '<path d="M6 2h8l5 5v15H6z"/><path d="M14 2v5h5"/>',
  archive: '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v11h14V9M10 13h4"/>',
  theme: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18a9 9 0 0 0 0-18" fill="currentColor"/>',
  cards: '<rect x="3" y="7" width="13" height="14" rx="2"/><path d="M8 3h11a2 2 0 0 1 2 2v12"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/>',
  trash: '<path d="M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15"/>',
};
export function icon(name, side = '') {
  const t = document.createElement('template');
  t.innerHTML = `<svg class="ico${side ? ` ${side}` : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
  return t.content.firstChild;
}
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const KEY = 'almanac', LEGACY_KEY = 'fieldbook';
const OBJ_KEYS = ['built', 'drafts', 'scratch', 'guesses', 'read', 'stages', 'cards', 'solved', 'notes', 'met', 'know', 'activity', 'spots'];
const ARR_KEYS = ['snippets', 'pins'];
const isPlain = (x) => Boolean(x) && typeof x === 'object' && !Array.isArray(x);
const blank = () => ({ built: {}, drafts: {}, scratch: {}, guesses: {}, read: {}, stages: {}, cards: {}, solved: {}, notes: {}, activity: {}, spots: {}, snippets: [], pins: [], last: null });
export function sanitizeState(raw) {
  const out = blank();
  if (!isPlain(raw)) return out;
  for (const k of OBJ_KEYS) if (isPlain(raw[k])) out[k] = { ...raw[k] };
  for (const k of ARR_KEYS) if (Array.isArray(raw[k])) out[k] = raw[k].filter((x) => isPlain(x));
  if (typeof raw.last === 'string' || raw.last === null) out.last = raw.last;
  if (typeof raw.lastStep === 'string') out.lastStep = raw.lastStep;
  if (typeof raw.lastPage === 'string' && /^#\/[a-z]\/[\w./-]+$/.test(raw.lastPage)) out.lastPage = raw.lastPage;
  if (typeof raw.theme === 'string' && ['', 'light', 'dark'].includes(raw.theme)) out.theme = raw.theme;
  if (typeof raw.system === 'number' && Number.isInteger(raw.system)) out.system = raw.system;
  return out;
}
const SPOTS = 80; // how many reading places to remember
const readRaw = () => { try { return typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null; } catch { return null; } };
const announce = (name) => { if (typeof dispatchEvent === 'function') dispatchEvent(new Event(name)); };
// `seen` is the saved text this tab last read or wrote. If the saved text is different, another tab has saved since.
let state, seen = readRaw(), saveFailed = false;
try { state = sanitizeState(JSON.parse(seen || (typeof localStorage !== 'undefined' && localStorage.getItem(LEGACY_KEY)) || '{}')); } catch { state = blank(); }
function takeNewer() {
  const raw = readRaw();
  if (!raw || raw === seen) return false;
  try { state = sanitizeState(JSON.parse(raw)); } catch { return false; }
  seen = raw;
  return true;
}
export const store = {
  get: () => state,
  get failed() { return saveFailed; },
  // Starts from the newest saved copy, so two open tabs do not erase each other's work.
  save(fn, { quiet = false } = {}) {
    takeNewer();
    fn(state);
    const was = saveFailed;
    try {
      if (typeof localStorage !== 'undefined') { const raw = JSON.stringify(state); localStorage.setItem(KEY, raw); seen = raw; }
      saveFailed = false;
    } catch { saveFailed = true; } // storage is full or blocked
    if (was !== saveFailed) announce('savestate');
    if (!quiet) announce('progress');
  },
  sync() { if (takeNewer()) announce('progress'); },
  replace(next) { seen = readRaw(); state = sanitizeState(next); this.save(() => {}); },
  // Where you were on a page: the paragraph at the top of the screen, and on a phone, Lesson or Code.
  keepSpot(hash, spot) {
    this.save((s) => {
      s.spots[hash] = { ...s.spots[hash], ...spot, at: Date.now() };
      const old = Object.entries(s.spots).sort((a, b) => (b[1]?.at || 0) - (a[1]?.at || 0)).slice(SPOTS);
      for (const [k] of old) delete s.spots[k];
    }, { quiet: true });
  },
};

// Local YYYY-MM-DD key so evening study counts on the user's actual calendar day.
export function dayKey(ts = Date.now()) {
  const d = ts instanceof Date ? ts : new Date(ts);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const ACT_KINDS = ['lessons', 'quizzes', 'chapters', 'cards', 'terms'];
function normalizeDay(raw) {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return { total: Math.floor(raw), lessons: 0, quizzes: 0, chapters: 0, cards: 0, terms: 0 };
  if (!isPlain(raw)) return null;
  const out = { total: 0, lessons: 0, quizzes: 0, chapters: 0, cards: 0, terms: 0 };
  let sum = 0;
  for (const k of ACT_KINDS) {
    const v = Number(raw[k]);
    if (Number.isFinite(v) && v > 0) { out[k] = Math.floor(v); sum += out[k]; }
  }
  const t = Number(raw.total);
  out.total = Number.isFinite(t) && t >= sum ? Math.floor(t) : sum;
  return out.total > 0 ? out : null;
}
export function bumpActivity(st, kind = 'lessons', n = 1, ts = Date.now()) {
  const k = dayKey(ts);
  if (!k || n <= 0) return;
  st.activity ??= {};
  const cur = normalizeDay(st.activity[k]) || { total: 0, lessons: 0, quizzes: 0, chapters: 0, cards: 0, terms: 0 };
  cur.total += n;
  if (ACT_KINDS.includes(kind)) cur[kind] += n;
  st.activity[k] = cur;
}
export function activityMap(st = store.get()) {
  const map = new Map();
  const explicit = new Set();
  for (const [k, v] of Object.entries(st?.activity || {})) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) continue;
    const norm = normalizeDay(v);
    if (norm) { map.set(k, norm); explicit.add(k); }
  }
  // Backfill older progress timestamps for days not yet recorded in st.activity.
  const backfill = (ts, kind) => {
    if (typeof ts !== 'number' || !Number.isFinite(ts) || ts < 946684800000) return;
    const k = dayKey(ts);
    if (!k || explicit.has(k)) return;
    const cur = map.get(k) || { total: 0, lessons: 0, quizzes: 0, chapters: 0, cards: 0, terms: 0 };
    cur.total += 1;
    if (ACT_KINDS.includes(kind)) cur[kind] += 1;
    map.set(k, cur);
  };
  for (const b of Object.values(st?.built || {})) backfill(b?.at, 'lessons');
  for (const r of Object.values(st?.read || {})) backfill(r, 'chapters');
  for (const s of Object.values(st?.solved || {})) backfill(s, 'lessons');
  for (const m of Object.values(st?.met || {})) backfill(m, 'terms');
  for (const sc of Object.values(st?.scratch || {})) backfill(sc?.done, 'lessons');
  return map;
}
export function activityStats(map, now = Date.now(), weekCount = 52) {
  const todayDate = new Date(now);
  todayDate.setHours(12, 0, 0, 0);
  const todayStr = dayKey(todayDate);
  const dow = todayDate.getDay(); // 0 = Sun ... 6 = Sat
  const startDate = new Date(todayDate);
  startDate.setDate(todayDate.getDate() - dow - (weekCount - 1) * 7);

  const weeks = [];
  let total = 0, activeDays = 0, longestStreak = 0, run = 0;
  const cursor = new Date(startDate);
  for (let w = 0; w < weekCount; w++) {
    const days = [];
    for (let d = 0; d < 7; d++) {
      const key = dayKey(cursor);
      const future = cursor > todayDate;
      const entry = future ? null : (map.get(key) || null);
      const count = entry?.total || 0;
      if (!future) {
        total += count;
        if (count > 0) { activeDays++; run++; if (run > longestStreak) longestStreak = run; }
        else run = 0;
      }
      const level = count === 0 ? 0 : count <= 1 ? 1 : count <= 3 ? 2 : count <= 6 ? 3 : 4;
      days.push({ key, date: new Date(cursor), count, entry, level, future, isToday: key === todayStr });
      cursor.setDate(cursor.getDate() + 1);
    }
    weeks.push(days);
  }
  // Current streak counts consecutive active days ending today, or ending yesterday if today hasn't started yet.
  let currentStreak = 0;
  const check = new Date(todayDate);
  if (!(map.get(todayStr)?.total > 0)) check.setDate(check.getDate() - 1);
  while (map.get(dayKey(check))?.total > 0) {
    currentStreak++;
    check.setDate(check.getDate() - 1);
  }
  return { total, activeDays, currentStreak, longestStreak, today: map.get(todayStr)?.total || 0, todayKey: todayStr, weeks };
}

export function download(name, text, type = 'text/plain') {
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
// A label with several states that is always as wide as its longest one, so a button never resizes mid-click.
export function stack(states, now = Object.keys(states)[0]) {
  const el = h('span', { class: 'stack' }, Object.entries(states).map(([k, v]) => h('span', { 'data-k': k }, v)));
  el.show = (k) => { for (const x of el.children) x.toggleAttribute('data-off', x.dataset.k !== k); };
  el.show(now);
  return el;
}
export const copyLabel = (text, withIcon) => stack({ idle: [withIcon && icon('copy'), text], done: 'Copied', fail: 'Failed' });
export async function copy(text, button) {
  const label = button.querySelector('.stack');
  if (label?.show) {
    try { await navigator.clipboard.writeText(text); label.show('done'); } catch { label.show('fail'); }
    clearTimeout(label.timer);
    label.timer = setTimeout(() => label.show('idle'), 1400);
    return;
  }
  const old = [...button.childNodes];
  try { await navigator.clipboard.writeText(text); button.textContent = 'Copied'; } catch { button.textContent = 'Copy failed'; }
  setTimeout(() => { button.replaceChildren(...old); }, 1400);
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
