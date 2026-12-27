// Interactive architecture diagrams: card-based components on a blueprint canvas, directional wires, and live traveling payloads.
import { h, esc } from '/util.js';

// ---------- the parts, drawn around 0,0 in a space of about 72 by 56 ----------
const box = (x, y, w, h_, r, cls) => `<rect x="${x}" y="${y}" width="${w}" height="${h_}" rx="${r}" class="${cls}"/>`;
const ln = (x, y, w, cls = 'k3') => `<rect x="${x}" y="${y}" width="${w}" height="2.6" rx="1.3" class="${cls}"/>`;
const page = (x, y, w = 34, t = 46) => `<path d="M${x} ${y + 3}q0-3 3-3h${w - 13}l10 10v${t - 13}q0 3-3 3h${-(w - 6)}q-3 0-3-3z" class="k1"/><path d="M${x + w - 10} ${y}v7q0 3 3 3h7z" class="k2"/>`;
const disk = (y) => `<path d="M-25 ${y}v13a25 7 0 0 0 50 0v-13" class="side"/><ellipse cy="${y}" rx="25" ry="7" class="top"/><path d="M-16 ${y + 12}q6 3 12 3.4" class="gleam"/>`;
const ART = {
  person: `<circle cy="-12" r="11" class="skin"/><path d="M-21 24q0-20 21-20t21 20z" class="hue"/><path d="M-10-15q2-9 10-9t10 9q-6-5-10-4-6 1-10 4z" class="dark"/>`,
  phone: `${box(-16, -28, 32, 56, 6, 'dark')}${box(-13, -23, 26, 44, 2, 'k1')}${box(-9, -18, 15, 7, 3, 'k2')}${box(-6, -8, 15, 7, 3, 'hue')}${box(-9, 2, 18, 7, 3, 'k2')}${box(-5, 23.4, 10, 1.6, .8, 'k2')}`,
  browser: `${box(-34, -25, 68, 50, 5, 'k1')}<path d="M-34-15v-5q0-5 5-5h58q5 0 5 5v5z" class="k2"/><circle cx="-28" cy="-20" r="1.8" class="bad"/><circle cx="-22" cy="-20" r="1.8" class="warm"/><circle cx="-16" cy="-20" r="1.8" class="ok"/>${box(-9, -22.5, 36, 5, 2.5, 'k1')}${ln(-27, -7, 30)}${ln(-27, 0, 42, 'k2')}${ln(-27, 7, 36, 'k2')}${box(-27, 14, 17, 6, 3, 'hue')}`,
  terminal: `${box(-33, -24, 66, 48, 5, 'dark')}<path d="M-25-11l7 6-7 6" class="glow"/>${box(-12, -1, 16, 2.6, 1, 'ok')}${box(-25, 9, 34, 2.6, 1, 'k3')}`,
  doc: `${page(-18, -24, 36, 48)}${ln(-11, -11, 14)}${ln(-11, -4, 22)}${ln(-11, 3, 22)}${ln(-11, 10, 16)}`,
  docs: `<g transform="translate(9 -5)">${page(-18, -21, 34, 42)}</g><g transform="translate(-6 3)">${page(-18, -22, 34, 44)}${ln(-11, -9, 12)}${ln(-11, -2, 20)}${ln(-11, 5, 20)}${ln(-11, 12, 13)}</g>`,
  pieces: `${[[-32, -22], [2, -22], [-32, 3], [2, 3]].map(([x, y]) => `${box(x, y, 30, 20, 3, 'k1')}${ln(x + 5, y + 5, 19)}${ln(x + 5, y + 11, 13, 'k2')}`).join('')}`,
  db: `${disk(10)}${disk(-3)}${disk(-16)}`,
  vectors: `${disk(12)}${disk(-1)}<ellipse cy="-14" rx="25" ry="9" class="top"/>${[[-14, -15], [-8, -11], [-3, -17], [8, -15], [14, -12], [5, -10]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="1.9" class="${i < 3 ? 'hue' : 'warm'}"/>`).join('')}`,
  server: `${[-25, -8, 9].map((y) => `${box(-29, y, 58, 15, 3, 'metal')}${box(-25, y + 5, 22, 1.8, .9, 'k3')}${box(-25, y + 8.6, 22, 1.8, .9, 'k3')}<circle cx="15" cy="${y + 7.5}" r="2" class="ok"/><circle cx="22" cy="${y + 7.5}" r="2" class="hue"/>`).join('')}`,
  gpu: `${box(-35, -19, 70, 36, 4, 'metal')}${[-16, 14].map((x) => `<circle cx="${x}" cy="-1" r="13" class="dark"/>${[0, 60, 120, 180, 240, 300].map((a) => `<path d="M0 0q6-3 10-8-1 7-10 8z" transform="translate(${x} -1) rotate(${a})" class="k3"/>`).join('')}<circle cx="${x}" cy="-1" r="3" class="metal"/>`).join('')}${box(-28, 17, 40, 6, 1, 'warm')}`,
  model: `${box(-26, -26, 52, 52, 9, 'huebox')}${[[-13, -11], [-13, 11], [2, -15], [2, 0], [2, 15], [15, -6], [15, 8]].map(([x, y], i, a) => a.slice(i + 1).filter(([u]) => u > x && u - x < 18).map(([u, v]) => `<path d="M${x} ${y}L${u} ${v}" class="thread"/>`).join('') + `<circle cx="${x}" cy="${y}" r="3.2" class="node-dot"/>`).join('')}`,
  queue: `<path d="M-35-13h70M-35 15h70" class="rail"/>${[-31, -12, 7].map((x, i) => `${box(x, -9, 16, 20, 2.5, i === 2 ? 'hue' : 'k1')}${i === 2 ? '' : ln(x + 4, -3, 8) + ln(x + 4, 3, 6, 'k2')}`).join('')}<path d="M27-4l6 5-6 5" class="glow2"/>`,
  gate: `<path d="M0-27l23 8v15q0 20-23 31-23-11-23-31v-15z" class="okbox"/><path d="M-9-1l7 8 13-15" class="tick"/>`,
  cache: `${box(-26, -20, 52, 40, 4, 'metal')}${[-18, -8, 2, 12].flatMap((x) => [`<path d="M${x + 3}-26v6M${x + 3} 20v6" class="pin"/>`]).join('')}<path d="M4-14l-12 16h8l-4 13 13-18h-8z" class="warm"/>`,
  meter: `<path d="M-28 16a28 28 0 0 1 56 0z" class="k1"/><path d="M-21 13a21 21 0 0 1 12-17" class="arc ok-l"/><path d="M-6-7a21 21 0 0 1 14 0" class="arc warm-l"/><path d="M12-3a21 21 0 0 1 9 16" class="arc bad-l"/><path d="M0 14l11-14" class="needle"/><circle cy="14" r="4" class="dark"/>`,
  mail: `${box(-30, -20, 60, 40, 4, 'k1')}<path d="M-28-17l28 21 28-21" class="fold"/>`,
  code: `${box(-31, -24, 62, 48, 5, 'dark')}<path d="M-11-9l-9 9 9 9M11-9l9 9-9 9M4-12l-8 24" class="glow"/>`,
  tool: `${box(-27, -14, 54, 36, 5, 'warm')}<path d="M-10-14v-6q0-4 4-4h12q4 0 4 4v6" class="handle"/>${box(-27, 0, 54, 4, 0, 'dark')}${box(-6, -3, 12, 10, 2, 'k1')}`,
  book: `<path d="M0-18q-14-8-31-4v40q17-4 31 4 14-8 31-4v-40q-17-4-31 4z" class="k1"/><path d="M0-18v40" class="fold"/>${ln(-24, -11, 17)}${ln(-24, -4, 17)}${ln(-24, 3, 12)}${ln(8, -11, 17)}${ln(8, -4, 13)}`,
  clock: `<circle r="25" class="k1"/><circle r="25" class="fold"/><path d="M0-15v15l10 6" class="needle"/><circle r="2.4" class="dark"/>`,
  judge: `<path d="M0-24v44M-16 20h32M-24-15h48" class="needle"/><path d="M-33 2l9-17 9 17a9 5 0 0 1-18 0zM15 2l9-17 9 17a9 5 0 0 1-18 0z" class="warm"/>`,
  mic: `${box(-9, -26, 18, 33, 9, 'metal')}<path d="M-16-4a16 16 0 0 0 32 0M0 12v11M-10 23h20" class="needle"/>`,
  speaker: `<path d="M-24-9h12l16-13v44l-16-13h-12z" class="metal"/><path d="M12-10a14 14 0 0 1 0 20M19-17a24 24 0 0 1 0 34" class="glow2"/>`,
  log: `${box(-26, -26, 52, 52, 4, 'k1')}${[-18, -9, 0, 9, 18].map((y, i) => `<circle cx="-18" cy="${y + 1}" r="2" class="${i === 3 ? 'bad' : 'ok'}"/>${ln(-12, y, [28, 20, 31, 24, 16][i], 'k2')}`).join('')}`,
  grid: `${[0, 1, 2, 3].flatMap((r) => [0, 1, 2, 3, 4].map((c) => box(-29 + c * 12, -23 + r * 12, 10, 10, 1.5, ['hue', 'k2', 'huebox', 'k1', 'warm'][(r * 3 + c * 2) % 5]))).join('')}`,
  image: `${box(-31, -23, 62, 46, 4, 'k1')}${box(-27, -19, 54, 38, 2, 'sky')}<circle cx="14" cy="-8" r="5" class="warm"/><path d="M-27 19v-9l15-15 14 14 8-7 17 14v3z" class="hill"/>`,
  folder: `<path d="M-31-15q0-4 4-4h16l6 6h28q4 0 4 4v24q0 4-4 4h-50q-4 0-4-4z" class="warm"/><path d="M-31-4h58v19q0 4-4 4h-50q-4 0-4-4z" class="warm2"/>`,
  key: `<circle cx="-13" r="13" class="warm"/><circle cx="-13" r="5" class="hole"/><path d="M0-3h30v14h-6v-7h-6v5h-6v-5h-12z" class="warm"/>`,
  bin: `<path d="M-18-13h36l-4 37h-28z" class="metal"/>${box(-23, -20, 46, 6, 2, 'dark')}${box(-7, -25, 14, 5, 2, 'dark')}<path d="M-7-6l1 23M7-6l-1 23" class="pin"/>`,
  cloud: `<path d="M-22 18a14 14 0 0 1 0-27 18 18 0 0 1 34-5 16 16 0 0 1 9 32z" class="k1"/><path d="M-22 18a14 14 0 0 1 0-27 18 18 0 0 1 34-5 16 16 0 0 1 9 32z" class="fold"/>`,
  switch: `<circle r="24" class="metal"/><path d="M-14 0h9L9-12M-5 0h18M-5 0L9 12" class="glow3"/>`,
};
export const kinds = Object.keys(ART);
const MARKER = (id, cls) => `<marker id="${id}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="8" markerHeight="8" orient="auto" markerUnits="userSpaceOnUse"><path d="M1.5 1.5L8.5 5L1.5 8.5Z" class="${cls}"/></marker>`;
const DEFS = `<defs>${[['gK1', '--p1', '--p2'], ['gMetal', '--m1', '--m2'], ['gHue', '--h1', '--h2'], ['gWarm', '--w1', '--w2'], ['gDark', '--d1', '--d2'], ['gOk', '--o1', '--o2']].map(([id, a, b]) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(${a})"/><stop offset="1" style="stop-color:var(${b})"/></linearGradient>`).join('')}${MARKER('arr-idle', 'arr-idle')}${MARKER('arr-been', 'arr-been')}${MARKER('arr-on', 'arr-on')}${MARKER('arr-bad', 'arr-bad')}<filter id="lift" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="2" stdDeviation="2" flood-opacity=".18"/></filter></defs>`;
let defsMounted = false;
function ensureDefs() {
  if (defsMounted || typeof document === 'undefined') return;
  defsMounted = true;
  const wrap = h('div', { 'aria-hidden': 'true', class: 'pic-defs', html: `<svg width="0" height="0">${DEFS}</svg>` });
  document.body.append(wrap);
}

// ---------- reading a diagram ----------
// # slug | Title | The one thing it shows
// id kind col,row Label :: what it is ([[term]] allowed)
// a > b, b > c          the lines
// = Situation
// a>b | what travels :: what happens      a!b means it fails; a alone lights one part
export function parsePictures(raw) {
  return new Map(raw.replace(/\r/g, '').split(/^# /m).slice(1).map((b) => {
    const [head, ...ls] = b.trim().split('\n'), [slug, title, claim] = head.split(' | ').map((s) => s.trim());
    const p = { slug, title, claim, nodes: [], links: [], runs: [] };
    for (const l of ls.filter(Boolean)) {
      if (l.startsWith('= ')) { p.runs.push({ name: l.slice(2).trim(), steps: [] }); continue; }
      if (p.runs.length) { const m = l.match(/^(\w+)(?:([>!])(\w+))?(?: \| (.*?))? :: (.*)$/); if (!m) throw new Error(`${slug}: bad step ${l}`); p.runs.at(-1).steps.push({ a: m[1], b: m[3], bad: m[2] === '!', data: m[4], say: m[5] }); continue; }
      const n = l.match(/^(\w+) (\w+) (\d+),(\d+) (.*?)(?: :: (.*))?$/);
      if (n) p.nodes.push({ id: n[1], kind: n[2], c: +n[3], r: +n[4], label: n[5], about: n[6] || '' });
      else p.links.push(...l.split(',').map((x) => x.trim().split(/ > /)));
    }
    return [slug, p];
  }));
}
export function checkPicture(p) {
  const ids = new Set(p.nodes.map((n) => n.id)), bad = [], at = new Set();
  for (const n of p.nodes) { if (!ART[n.kind]) bad.push(`no drawing ${n.kind}`); const k = `${n.c},${n.r}`; if (at.has(k)) bad.push(`two parts at ${k}`); at.add(k); }
  for (const [a, b] of p.links) if (!ids.has(a) || !ids.has(b)) bad.push(`line ${a} > ${b}`);
  for (const r of p.runs) { if (!r.steps.length) bad.push(`empty situation ${r.name}`); for (const s of r.steps) if (!ids.has(s.a) || (s.b && !p.links.some(([x, y]) => (x === s.a && y === s.b) || (x === s.b && y === s.a)))) bad.push(`step ${s.a}>${s.b} has no line`); }
  if (!p.claim || !p.runs.length) bad.push('incomplete');
  return bad;
}

// ---------- drawing ----------
const wrap = (t, n = 16) => t.split(' ').reduce((ls, w) => { if (ls.length && (ls.at(-1) + ' ' + w).length <= n) ls[ls.length - 1] += ` ${w}`; else ls.push(w); return ls; }, []);
let uid = 0;
export function zoomImage(src, alt) {
  const dlg = h('dialog', { class: 'lightbox', 'aria-label': alt, onclick: (e) => { if (e.target === dlg) dlg.close(); } },
    h('div', { class: 'lb-bar' }, h('b', {}, alt), h('button', { class: 'quiet', onclick: () => dlg.close() }, 'Close')),
    h('img', { src, alt, width: '1120', height: '630' }));
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}
export function mediaCard({ title, caption, image, video }) {
  const body = video
    ? h('video', { class: 'visual-video', src: video, poster: image || undefined, controls: true, playsinline: true, preload: 'metadata' })
    : h('button', { class: 'visual-zoom', type: 'button', 'aria-label': `Enlarge illustration: ${title}`, onclick: () => zoomImage(image, title) },
        h('img', { class: 'visual-img', src: image, alt: title, loading: 'lazy', decoding: 'async', width: '1120', height: '630' }),
        h('span', { class: 'zoom-hint' }, 'Click to enlarge'));
  return h('figure', { class: 'visual-card' },
    h('figcaption', {}, h('span', {}, title), video && image && h('button', { class: 'quiet', type: 'button', onclick: () => zoomImage(image, title) }, 'View diagram')),
    body,
    caption && h('p', { class: 'muted' }, caption));
}

function wirePaths(A, B, hasMid) {
  const dc = B.c - A.c, dr = B.r - A.r, cyA = A.y + 12, cyB = B.y + 12;
  if (dr === 0) {
    if (hasMid) {
      const topY = A.y - 48, archY = A.y - 84;
      return { d: `M${A.x} ${topY}C${A.x} ${archY} ${B.x} ${archY} ${B.x} ${topY}`, rev: `M${B.x} ${topY}C${B.x} ${archY} ${A.x} ${archY} ${A.x} ${topY}` };
    }
    const s = Math.sign(dc), x1 = A.x + s * 73, x2 = B.x - s * 73;
    return { d: `M${x1} ${cyA}L${x2} ${cyB}`, rev: `M${x2} ${cyB}L${x1} ${cyA}` };
  }
  if (dc === 0) {
    if (hasMid) {
      const rx = A.x + 73, archX = A.x + 114;
      return { d: `M${rx} ${cyA}C${archX} ${cyA} ${archX} ${cyB} ${rx} ${cyB}`, rev: `M${rx} ${cyB}C${archX} ${cyB} ${archX} ${cyA} ${rx} ${cyA}` };
    }
    const s = Math.sign(dr), y1 = A.y + (s > 0 ? 73 : -48), y2 = B.y - (s > 0 ? 48 : -73);
    return { d: `M${A.x} ${y1}L${B.x} ${y2}`, rev: `M${B.x} ${y2}L${A.x} ${y1}` };
  }
  const s = Math.sign(dc), x1 = A.x + s * 73, x2 = B.x - s * 73, mx = (x1 + x2) / 2;
  return { d: `M${x1} ${cyA}C${mx} ${cyA} ${mx} ${cyB} ${x2} ${cyB}`, rev: `M${x2} ${cyB}C${mx} ${cyB} ${mx} ${cyA} ${x1} ${cyA}` };
}

export function picture(p, { rich = esc, compact = false, media = null } = {}) {
  ensureDefs();
  const id = `p${++uid}`, host = h('div', { class: 'pic-draw' }), pill = h('div', { class: 'pic-pill', hidden: true });
  const stage = h('div', { class: 'pic-stage' }, host, pill, !compact && h('span', { class: 'pic-hint', 'aria-hidden': 'true' }, 'Click any card to inspect · ← → Space'));
  const cap = h('div', { class: 'pic-say', 'aria-live': 'polite' });
  const dots = h('div', { class: 'pic-dots', role: 'group', 'aria-label': 'Flow steps' });
  const trace = !compact ? h('ol', { class: 'pic-trace', 'aria-label': 'Request trace' }) : null;
  const counter = h('span', { class: 'pic-count' });
  let run = 0, at = -1, tall = null, geom = {}, vb = { w: 1, h: 1 }, xy = {}, timer = null, inspected = null;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const steps = () => p.runs[run].steps;
  const nodeBy = (nid) => p.nodes.find((x) => x.id === nid);
  const stopPlay = () => { if (timer) { clearInterval(timer); timer = null; playBtn.textContent = 'Play'; playBtn.setAttribute('aria-pressed', 'false'); playBtn.classList.remove('playing'); } };

  function placePill(x, y, data, bad, dir = '→', pos = 'center') {
    if (!data) { pill.hidden = true; return; }
    pill.hidden = false;
    pill.className = `pic-pill${bad ? ' bad' : ''}`;
    pill.innerHTML = `<span class="pic-pill-ico" aria-hidden="true">${bad ? '✕' : dir}</span><span>${esc(data)}</span>`;
    const px = Math.max(12, Math.min(88, (x / vb.w) * 100));
    const py = Math.max(7, Math.min(93, (y / vb.h) * 100));
    pill.style.left = `${px}%`;
    pill.style.top = `${py}%`;
    pill.dataset.pos = pos;
  }

  function draw() {
    const W = 204, H = tall ? 186 : 182, PADX = 38, PADY = 56;
    const pos = (n) => (tall ? [n.r, n.c] : [n.c, n.r]);
    const cols = Math.max(...p.nodes.map((n) => pos(n)[0])) + 1, rows = Math.max(...p.nodes.map((n) => pos(n)[1])) + 1;
    xy = Object.fromEntries(p.nodes.map((n) => { const [c, r] = pos(n); return [n.id, { x: PADX + c * W + W / 2, y: PADY + r * H + 52, c, r }]; }));
    vb = { w: cols * W + PADX * 2, h: rows * H + PADY + 40 };
    geom = {};
    const lines = p.links.map(([a, b]) => {
      const A = xy[a], B = xy[b], dc = B.c - A.c, dr = B.r - A.r;
      const mid = p.nodes.some((n) => { const q = xy[n.id]; return n.id !== a && n.id !== b && ((dr === 0 && q.r === A.r && (q.c - A.c) * (q.c - B.c) < 0) || (dc === 0 && q.c === A.c && (q.r - A.r) * (q.r - B.r) < 0)); });
      const key = `${a}>${b}`;
      geom[key] = wirePaths(A, B, mid);
      return `<path id="${id}-${a}-${b}" d="${geom[key].d}" class="wire" data-w="${key}" marker-end="url(#arr-idle)"/>`;
    }).join('');
    const nodes = p.nodes.map((n) => {
      const { x, y } = xy[n.id], ls = wrap(n.label), top = ls.length > 1 ? 37 : 44;
      const tip = n.about ? `<g class="info-dot" transform="translate(55 -31)"><circle r="7"/><text y="3.2" text-anchor="middle">i</text></g>` : '';
      return `<g class="part" data-n="${n.id}" transform="translate(${x} ${y})" ${n.about ? `role="button" tabindex="0" aria-label="${esc(n.label)}: inspect component"` : ''}>
        <rect x="-68" y="-44" width="136" height="112" rx="14" class="node-card"/>
        <rect x="-48" y="-34" width="96" height="58" rx="10" class="node-well"/>
        <g class="done-badge" transform="translate(-55 -31)"><circle r="7"/><path d="M-3 0.2l2 2.2 4-4.4"/></g>
        <g class="fail-badge" transform="translate(-55 -31)"><circle r="7.5"/><path d="M-2.8-2.8l5.6 5.6M2.8-2.8l-5.6 5.6"/></g>
        ${tip}
        <g class="art" transform="translate(0 -5) scale(0.84)" filter="url(#lift)">${ART[n.kind]}</g>
        ${ls.map((t, i) => `<text class="node-lbl" y="${top + i * 15}" text-anchor="middle">${esc(t)}</text>`).join('')}
      </g>`;
    }).join('');
    host.innerHTML = `<svg viewBox="0 0 ${vb.w} ${vb.h}" style="max-width:${cols * (tall ? 210 : 228)}px" role="group" aria-label="${esc(p.title)}">
      ${lines}
      <path class="wire-live" visibility="hidden"/>
      ${nodes}
      <g class="stop-mark" visibility="hidden"><circle r="12" class="stop-bg"/><path d="M-4.2-4.2L4.2 4.2M4.2-4.2L-4.2 4.2" class="stop-x"/></g>
      <g class="packet" visibility="hidden"><circle class="pulse" r="14"/><circle class="core" r="7"/></g>
    </svg>`;
    host.querySelectorAll('[role=button]').forEach((g) => {
      const go = () => about(g.dataset.n);
      g.addEventListener('click', go);
      g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    });
    if (inspected) about(inspected); else show(false);
  }

  function about(n) {
    stopPlay();
    inspected = n;
    const x = nodeBy(n);
    if (!x) return;
    host.querySelectorAll('.part').forEach((g) => g.classList.toggle('asked', g.dataset.n === n));
    pill.hidden = true;
    cap.replaceChildren(
      h('div', { class: 'pic-meta' },
        h('span', { class: 'pic-badge inspect' }, 'Component'),
        h('b', {}, x.label),
        at >= 0 && h('button', { class: 'quiet pic-backstep', type: 'button', onclick: () => { inspected = null; show(false); } }, `Resume step ${at + 1}`)),
      h('p', { html: rich(x.about) }));
  }

  function show(move = true) {
    inspected = null;
    const ss = steps(), svg = host.firstChild;
    if (!svg) return;
    const packet = svg.querySelector('.packet'), liveWire = svg.querySelector('.wire-live'), stopMark = svg.querySelector('.stop-mark');
    svg.classList.toggle('idle', at < 0);
    const s = ss[at], firstNode = ss[0]?.a;
    svg.querySelectorAll('.part').forEach((g) => {
      const n = g.dataset.n;
      const isFrom = Boolean(s && n === s.a), isTo = Boolean(s && s.b && n === s.b);
      const visited = at >= 0 && ss.slice(0, at).some((q) => q.a === n || (q.b === n && !q.bad));
      g.classList.remove('asked');
      g.classList.toggle('start-hint', at < 0 && n === firstNode);
      g.classList.toggle('from', isFrom && Boolean(s?.b));
      g.classList.toggle('on', s ? (s.b ? isTo : isFrom) : false);
      g.classList.toggle('been', visited && !isFrom && !isTo);
      g.classList.toggle('hurt', Boolean(s?.bad && n === s.b));
    });
    svg.querySelectorAll('.wire').forEach((w) => {
      w.classList.remove('been', 'muted-live');
      w.setAttribute('marker-end', 'url(#arr-idle)');
    });
    const findLink = (st) => (st.b ? (geom[`${st.a}>${st.b}`] ? { key: `${st.a}>${st.b}`, back: false } : geom[`${st.b}>${st.a}`] ? { key: `${st.b}>${st.a}`, back: true } : null) : null);
    ss.slice(0, Math.max(0, at)).forEach((prev) => {
      const f = findLink(prev), w = f && svg.querySelector(`[data-w="${f.key}"]`);
      if (w) { w.classList.add('been'); w.setAttribute('marker-end', 'url(#arr-been)'); }
    });
    packet.setAttribute('visibility', 'hidden');
    liveWire.setAttribute('visibility', 'hidden');
    stopMark.setAttribute('visibility', 'hidden');
    pill.hidden = true;

    const link = s && findLink(s);
    if (link) {
      const base = svg.querySelector(`[data-w="${link.key}"]`);
      if (base) base.classList.add('muted-live');
      const d = link.back ? geom[link.key].rev : geom[link.key].d;
      liveWire.setAttribute('d', d);
      liveWire.setAttribute('visibility', 'visible');
      liveWire.setAttribute('class', `wire-live ${s.bad ? 'hurt' : 'on'}`);
      liveWire.setAttribute('marker-end', s.bad ? 'none' : 'url(#arr-on)');
      const A = xy[s.a], B = xy[s.b], dx = B.x - A.x, dy = B.y - A.y;
      const horiz = A.r === B.r, vert = A.c === B.c;
      const dir = Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? '→' : '←') : (dy >= 0 ? '↓' : '↑');
      const len = liveWire.getTotalLength(), goal = s.bad ? 0.56 : 1;
      const putOrb = (t) => { const q = liveWire.getPointAtLength(len * t); packet.setAttribute('transform', `translate(${q.x} ${q.y})`); return q; };
      const midPt = liveWire.getPointAtLength(len * (s.bad ? 0.56 : 0.5));
      const settleY = horiz && midPt.y > A.y - 44 ? A.y - 52 : midPt.y;
      const pillPos = horiz ? 'above' : vert ? 'center' : 'above';
      if (s.bad) {
        stopMark.setAttribute('transform', `translate(${midPt.x} ${midPt.y})`);
        stopMark.setAttribute('visibility', 'visible');
      }
      packet.setAttribute('visibility', 'visible');
      packet.classList.toggle('bad', s.bad);
      if (still || !move) {
        putOrb(goal);
        placePill(midPt.x, settleY, s.data, s.bad, dir, pillPos);
      } else {
        const t0 = performance.now(), mine = at, myRun = run;
        const tick = (t) => {
          const k = Math.min(1, (t - t0) / 680), ease = 1 - (1 - k) ** 3;
          putOrb(goal * ease);
          const pillT = s.bad ? goal * ease : Math.min(0.5, ease * 0.65);
          const pq = liveWire.getPointAtLength(len * pillT);
          const py = horiz && pq.y > A.y - 44 ? A.y - 52 : pq.y;
          placePill(pq.x, py, s.data, s.bad, dir, pillPos);
          if (k < 1 && mine === at && myRun === run && packet.isConnected && !inspected) requestAnimationFrame(tick);
          else if (mine === at && myRun === run && !inspected) placePill(midPt.x, settleY, s.data, s.bad, dir, pillPos);
        };
        requestAnimationFrame(tick);
      }
    } else if (s && xy[s.a]) {
      const pt = xy[s.a];
      placePill(pt.x, pt.y - 52, s.data, s.bad, '•', 'above');
    }

    dots.replaceChildren(...ss.map((st, i) => {
      const fromL = nodeBy(st.a)?.label || st.a, toL = st.b ? nodeBy(st.b)?.label || st.b : '';
      const tip = `Step ${i + 1}: ${fromL}${toL ? ` ${st.bad ? '✕' : '→'} ${toL}` : ''}${st.data ? ` · ${st.data}` : ''}`;
      return h('button', { type: 'button', title: tip, class: `${i === at ? 'on' : i < at ? 'been' : ''}${st.bad ? ' bad' : ''}`, 'aria-label': tip, 'aria-current': i === at ? 'step' : null, onclick: () => { stopPlay(); at = i; show(); } });
    }));
    counter.textContent = at < 0 ? `${ss.length} steps` : `Step ${at + 1} / ${ss.length}`;
    if (trace) {
      trace.replaceChildren(...ss.map((st, i) => {
        const fromL = nodeBy(st.a)?.label || st.a, toL = st.b ? nodeBy(st.b)?.label || st.b : '';
        return h('li', { class: `${i === at ? 'on' : i < at ? 'been' : ''}${st.bad ? ' bad' : ''}` },
          h('button', { type: 'button', onclick: () => { stopPlay(); at = i; show(); } },
            h('span', { class: 'tr-num' }, `${i + 1}`),
            h('span', { class: 'tr-route' }, toL ? `${fromL} ${st.bad ? '✕' : '→'} ${toL}` : fromL),
            st.data && h('code', { class: st.bad ? 'bad' : '' }, st.data)));
      }));
    }
    if (s) {
      const fromL = nodeBy(s.a)?.label || s.a, toL = s.b ? nodeBy(s.b)?.label || s.b : '';
      cap.replaceChildren(
        h('div', { class: 'pic-meta' },
          h('span', { class: `pic-badge${s.bad ? ' bad' : ''}` }, toL ? `${fromL} ${s.bad ? '✕' : '→'} ${toL}` : fromL),
          s.data && h('code', { class: s.bad ? 'bad' : '' }, s.data)),
        h('p', { html: rich(s.say) }));
    } else {
      cap.replaceChildren(...[
        h('p', { html: rich(p.claim) }),
        !compact && h('p', { class: 'muted' }, 'Press Start walkthrough or Play to watch data travel through the system, or click any component card to see its job.'),
      ].filter(Boolean));
    }
    next.textContent = at < 0 ? 'Start walkthrough' : at >= ss.length - 1 ? 'Replay' : 'Next';
    back.disabled = at < 0;
    if (resetBtn) resetBtn.hidden = at < 0;
  }

  const next = h('button', { class: 'primary', type: 'button', onclick: () => { stopPlay(); at = at >= steps().length - 1 ? 0 : at + 1; show(); } });
  const back = h('button', { class: 'quiet', type: 'button', onclick: () => { stopPlay(); at--; show(); } }, 'Back');
  const resetBtn = !compact ? h('button', { class: 'quiet', type: 'button', hidden: true, onclick: () => { stopPlay(); at = -1; show(false); } }, 'Reset') : null;
  const playBtn = h('button', { class: 'quiet pic-play', type: 'button', 'aria-pressed': 'false', onclick: () => {
    if (timer) return stopPlay();
    if (at < 0 || at >= steps().length - 1) { at = 0; show(); }
    playBtn.textContent = 'Pause'; playBtn.setAttribute('aria-pressed', 'true'); playBtn.classList.add('playing');
    timer = setInterval(() => {
      if (!host.isConnected || at >= steps().length - 1) return stopPlay();
      at++; show();
    }, 2600);
  } }, 'Play');
  const pick = p.runs.length > 1 && h('fieldset', { class: 'seg pic-runs' },
    h('legend', { class: 'sr' }, 'Scenario'),
    h('div', {}, h('span', { class: 'pic-run-lbl', 'aria-hidden': 'true' }, 'Scenario'), p.runs.map((r, i) => h('label', {}, h('input', { type: 'radio', name: id, checked: !i, onchange: () => { stopPlay(); run = i; at = 0; show(); } }), h('span', {}, r.name)))));
  const flowPane = h('div', { class: 'pic-pane' },
    pick,
    stage,
    dots,
    h('div', { class: 'pic-foot' }, cap, h('div', { class: 'pic-actions' }, counter, h('div', { class: 'row' }, back, !compact && playBtn, next, resetBtn))),
    trace);
  const tabs = [];
  let mediaPane = null, modeBar = null;
  if (media && !compact && (media.image || media.video)) {
    tabs.push(['flow', 'Interactive flow']);
    if (media.image) tabs.push(['image', 'Illustrated overview']);
    if (media.video) tabs.push(['video', 'Watch clip']);
    mediaPane = h('div', { class: 'pic-media', hidden: true });
    const setMode = (mode) => {
      stopPlay();
      flowPane.hidden = mode !== 'flow';
      mediaPane.hidden = mode === 'flow';
      if (mode === 'image') mediaPane.replaceChildren(h('button', { class: 'visual-zoom', type: 'button', 'aria-label': `Enlarge illustration: ${p.title}`, onclick: () => zoomImage(media.image, p.title) }, h('img', { class: 'visual-img', src: media.image, alt: p.title, loading: 'lazy', decoding: 'async', width: '1120', height: '630' }), h('span', { class: 'zoom-hint' }, 'Click to enlarge')), h('p', { class: 'muted', html: rich(p.claim) }));
      else if (mode === 'video') mediaPane.replaceChildren(h('video', { class: 'visual-video', src: media.video, poster: media.image || undefined, controls: true, playsinline: true, preload: 'metadata' }), h('p', { class: 'muted', html: rich(p.claim) }));
    };
    modeBar = h('fieldset', { class: 'seg pic-modes' }, h('legend', { class: 'sr' }, 'View'), h('div', {}, tabs.map(([m, label], i) => h('label', {}, h('input', { type: 'radio', name: `${id}-m`, checked: !i, onchange: () => setMode(m) }), h('span', {}, label)))));
  }
  const el = h('figure', { class: `pic${compact ? ' compact' : ''}`, tabindex: compact ? null : '0' },
    h('div', { class: 'pic-head' }, h('div', { class: 'pic-title' }, h('figcaption', {}, p.title)), modeBar),
    flowPane, mediaPane);
  el.addEventListener('keydown', (e) => {
    if (flowPane.hidden || e.target.closest('input, textarea, select')) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); next.click(); }
    else if (e.key === 'ArrowLeft' && at >= 0) { e.preventDefault(); back.click(); }
    else if (e.key === ' ' && e.target === el) { e.preventDefault(); playBtn.click(); }
    else if (e.key === 'Escape' && inspected) { inspected = null; show(false); }
  });
  let raf = 0;
  new ResizeObserver(() => {
    const w = host.clientWidth;
    if (!w) return;
    const cols = Math.max(...p.nodes.map((n) => n.c)) + 1, rows = Math.max(...p.nodes.map((n) => n.r)) + 1;
    const t = w / cols < 136 && rows < cols;
    if (t !== tall) { tall = t; cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { if (host.isConnected) draw(); }); }
  }).observe(host);
  tall = false; draw();
  return el;
}
