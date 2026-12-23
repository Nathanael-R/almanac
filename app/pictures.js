// Diagrams you can walk through: parts drawn as real things, and a packet that travels between them.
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
const DEFS = `<defs>${[['gK1', '--p1', '--p2'], ['gMetal', '--m1', '--m2'], ['gHue', '--h1', '--h2'], ['gWarm', '--w1', '--w2'], ['gDark', '--d1', '--d2'], ['gOk', '--o1', '--o2']].map(([id, a, b]) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(${a})"/><stop offset="1" style="stop-color:var(${b})"/></linearGradient>`).join('')}<filter id="lift" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="2.5" stdDeviation="2.4" flood-opacity=".22"/></filter></defs>`;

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
const wrap = (t, n = 17) => t.split(' ').reduce((ls, w) => { if (ls.length && (ls.at(-1) + ' ' + w).length <= n) ls[ls.length - 1] += ` ${w}`; else ls.push(w); return ls; }, []);
let uid = 0;
export function picture(p, { rich = esc, compact = false } = {}) {
  const id = `p${++uid}`, host = h('div', { class: 'pic-draw' }), cap = h('div', { class: 'pic-say', 'aria-live': 'polite' });
  let run = 0, at = -1, tall = null, timer = null, paths = {};
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const steps = () => p.runs[run].steps;
  function draw() {
    const W = 168, H = tall ? 150 : 146, pos = (n) => (tall ? [n.r, n.c] : [n.c, n.r]);
    const cols = Math.max(...p.nodes.map((n) => pos(n)[0])) + 1, rows = Math.max(...p.nodes.map((n) => pos(n)[1])) + 1;
    const xy = Object.fromEntries(p.nodes.map((n) => { const [c, r] = pos(n); return [n.id, { x: c * W + W / 2, y: r * H + 46, c, r }]; }));
    paths = {};
    const lines = p.links.map(([a, b]) => {
      const A = xy[a], B = xy[b], dc = B.c - A.c, dr = B.r - A.r; let d;
      const mid = p.nodes.some((n) => { const q = xy[n.id]; return n.id !== a && n.id !== b && ((dr === 0 && q.r === A.r && (q.c - A.c) * (q.c - B.c) < 0) || (dc === 0 && q.c === A.c && (q.r - A.r) * (q.r - B.r) < 0)); });
      if (dr === 0) { const s = Math.sign(dc), x1 = A.x + s * 42, x2 = B.x - s * 42; d = mid ? `M${A.x} ${A.y - 34}C${A.x} ${A.y - 62} ${B.x} ${A.y - 62} ${B.x} ${B.y - 34}` : `M${x1} ${A.y}L${x2} ${B.y}`; }
      else if (dc === 0) { const s = Math.sign(dr), y1 = A.y + (s > 0 ? 74 : -34), y2 = B.y - (s > 0 ? 34 : -74); d = mid ? `M${A.x + 42} ${A.y}C${A.x + 82} ${A.y} ${B.x + 82} ${B.y} ${B.x + 42} ${B.y}` : `M${A.x} ${y1}L${B.x} ${y2}`; }
      else { const s = Math.sign(dc), x1 = A.x + s * 42, x2 = B.x - s * 42, m = (x1 + x2) / 2; d = `M${x1} ${A.y}C${m} ${A.y} ${m} ${B.y} ${x2} ${B.y}`; }
      const key = `${a}>${b}`; paths[key] = `${id}-${a}-${b}`;
      return `<path id="${paths[key]}" d="${d}" class="wire" data-w="${key}"/>`;
    }).join('');
    const nodes = p.nodes.map((n) => { const { x, y } = xy[n.id]; return `<g class="part" data-n="${n.id}" transform="translate(${x} ${y})" ${n.about ? `role="button" tabindex="0" aria-label="${esc(n.label)}: what is it?"` : ''}><rect x="-62" y="-38" width="124" height="112" rx="12" class="hit"/><g filter="url(#lift)">${ART[n.kind]}</g>${wrap(n.label).map((t, i) => `<text y="${46 + i * 16}" text-anchor="middle">${esc(t)}</text>`).join('')}</g>`; }).join('');
    host.innerHTML = `<svg viewBox="0 0 ${cols * W} ${rows * H - 8}" style="max-width:${cols * (tall ? 190 : 200)}px" role="group" aria-label="${esc(p.title)}">${DEFS}${lines}${nodes}<g class="packet" visibility="hidden"><circle r="7"/></g></svg>`;
    host.querySelectorAll('[role=button]').forEach((g) => { const go = () => about(g.dataset.n); g.addEventListener('click', go); g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }); });
    show(false);
  }
  function about(n) { stop(); const x = p.nodes.find((y) => y.id === n); cap.replaceChildren(h('p', {}, h('b', {}, `${x.label}. `), h('span', { html: rich(x.about) }))); host.querySelectorAll('.part').forEach((g) => g.classList.toggle('asked', g.dataset.n === n)); }
  function show(move = true) {
    const ss = steps(), svg = host.firstChild, packet = svg.querySelector('.packet'); svg.classList.toggle('idle', at < 0);
    svg.querySelectorAll('.part').forEach((g) => { const n = g.dataset.n, s = ss[at]; g.classList.remove('asked'); g.classList.toggle('on', s ? n === (s.b || s.a) || n === s.a : false); g.classList.toggle('been', ss.slice(0, at).some((q) => q.a === n || (q.b === n && !q.bad))); g.classList.toggle('hurt', Boolean(s?.bad && n === s.b)); });
    svg.querySelectorAll('.wire').forEach((w) => { w.classList.remove('on', 'hurt', 'been'); });
    const wire = (s) => (s.b ? svg.querySelector(`[data-w="${s.a}>${s.b}"]`) || svg.querySelector(`[data-w="${s.b}>${s.a}"]`) : null);
    ss.slice(0, Math.max(0, at)).forEach((s) => wire(s)?.classList.add('been'));
    packet.setAttribute('visibility', 'hidden');
    const s = ss[at], w = s && wire(s);
    if (w) {
      w.classList.remove('been'); w.classList.add(s.bad ? 'hurt' : 'on');
      const back = w.dataset.w !== `${s.a}>${s.b}`, len = w.getTotalLength(), put = (t) => { const q = w.getPointAtLength(len * (back ? 1 - t : t)); packet.setAttribute('transform', `translate(${q.x} ${q.y})`); };
      packet.setAttribute('visibility', 'visible'); packet.classList.toggle('bad', s.bad);
      const goal = s.bad ? 0.55 : 1;
      if (still || !move) put(goal); else { const t0 = performance.now(), mine = at; const tick = (t) => { const k = Math.min(1, (t - t0) / 620); put(goal * (1 - (1 - k) ** 3)); if (k < 1 && mine === at && packet.isConnected) requestAnimationFrame(tick); }; requestAnimationFrame(tick); }
    }
    cap.replaceChildren(...(s ? [h('p', { class: 'pic-step' }, h('b', {}, `${at + 1} of ${ss.length}`), s.data && h('code', { class: s.bad ? 'bad' : '' }, s.data)), h('p', { html: rich(s.say) })] : [h('p', { html: rich(p.claim) }), !compact && h('p', { class: 'muted' }, 'Follow it with Next, or select a part to see what it is.')].filter(Boolean)));
    next.textContent = at < 0 ? 'Follow it' : at >= ss.length - 1 ? 'Again' : 'Next'; back.disabled = at < 0;
  }
  const stop = () => { clearInterval(timer); timer = null; };
  const next = h('button', { class: 'primary', onclick: () => { stop(); at = at >= steps().length - 1 ? 0 : at + 1; show(); } }), back = h('button', { class: 'quiet', onclick: () => { stop(); at--; show(); } }, 'Back');
  const pick = p.runs.length > 1 && h('fieldset', { class: 'seg' }, h('legend', { class: 'sr' }, 'Situation'), h('div', {}, p.runs.map((r, i) => h('label', {}, h('input', { type: 'radio', name: id, checked: !i, onchange: () => { stop(); run = i; at = 0; show(); } }), h('span', {}, r.name)))));
  const el = h('figure', { class: 'pic' }, h('figcaption', {}, p.title), pick, host, h('div', { class: 'pic-foot' }, cap, h('div', { class: 'row' }, next, back)));
  new ResizeObserver(() => { const w = host.clientWidth; if (!w) return; const cols = Math.max(...p.nodes.map((n) => n.c)) + 1, rows = Math.max(...p.nodes.map((n) => n.r)) + 1, t = w / cols < 118 && rows < cols; if (t !== tall) { tall = t; draw(); } }).observe(host);
  tall = false; draw();
  return el;
}
