import { h, esc, Index, words } from '/util.js';

const HANDBOOK = `ANNUAL LEAVE POLICY
Full-time employees receive 25 days of paid annual leave each year. Leave requests must be submitted at least 14 days before the intended start date. Exception: contractors receive 0 paid leave days and bill hourly.

REMOTE WORK POLICY
Employees may work remotely up to three days per week. Remote work arrangements must be approved by their team manager.

EQUIPMENT POLICY
New employees receive a company laptop during onboarding. Damaged equipment (error code IT-404) should be reported to the IT department within 48 hours.

TRAINING POLICY
Employees receive an annual professional development budget of $1,500. This budget can be used for courses, certifications, and technical conferences.

DEPLOYMENT POLICY
The engineering team deploys production updates every Thursday. Emergency deployments require approval from the engineering lead.`;

let uid = 0;
const fmt = (n, d = 0) => Number(n).toLocaleString('en', { maximumFractionDigits: d });
const money = (n) => (n >= 100 ? `$${fmt(n)}` : `$${n.toFixed(n < 1 ? 4 : 2)}`);
const pct = (x, d = 0) => `${(x * 100).toFixed(d)}%`;

function slider(label, min, max, step, value, show = (v) => fmt(v, 2)) {
  const id = `s${++uid}`, out = h('output', { for: id }, show(value));
  const input = h('input', { type: 'range', id, min: String(min), max: String(max), step: String(step), value: String(value) });
  input.addEventListener('input', () => { out.textContent = show(+input.value); });
  return { el: h('div', { class: 'ctl' }, h('label', { for: id }, label, out), input), get v() { return +input.value; } };
}
function pick(label, options, value) {
  const id = `s${++uid}`, s = h('select', { id }, options.map((o) => h('option', { value: o[0] ?? o, selected: (o[0] ?? o) === value }, o[1] ?? o)));
  return { el: h('div', { class: 'ctl' }, h('label', { for: id }, label), s), get v() { return s.value; } };
}
function check(label, on = false) {
  const i = h('input', { type: 'checkbox', checked: on });
  return { el: h('label', { class: 'tick' }, i, label), get v() { return i.checked; } };
}
function field(label, value, rows = 1) {
  const id = `s${++uid}`, i = rows > 1 ? h('textarea', { id, rows }) : h('input', { type: 'text', id });
  i.value = value;
  return { el: h('div', { class: 'ctl wide' }, h('label', { for: id }, label), i), get v() { return i.value; }, set v(x) { i.value = x; } };
}
const bars = (rows) => h('div', { class: 'bars' }, rows.map(([name, share, text, cls]) => [
  h('span', { class: 'name' }, name), h('span', { class: 'track' }, h('i', { class: cls || '', style: `width:${Math.max(0, Math.min(1, share)) * 100}%` })), h('span', { class: 'val' }, text)]));
const figures = (rows) => h('dl', { class: 'figures' }, rows.map(([k, v, cls]) => h('div', { class: cls || '' }, h('dt', {}, k), h('dd', {}, v))));
const say = (...t) => h('p', { class: 'say' }, ...t);

function lab(title, intro, controls, draw) {
  return { title, intro, mount() {
    const c = controls(), out = h('div', { class: 'result', 'aria-live': 'polite' });
    const update = () => out.replaceChildren(...[draw(c)].flat());
    const box = h('div', { class: 'controls' }, Object.values(c).map((x) => x.el));
    box.addEventListener('input', update);
    box.addEventListener('change', update);
    update();
    return h('div', {}, box, out);
  } };
}

// Learn BPE merges from a realistic mixed corpus (prose, code, JSON) once, then apply them step by step.
const corpus = 'the model reads tokens and the model predicts the next token . low lower lowest new newer newest token tokens tokenizer tokenization embedding embeddings retrieval retrieve retrieved engineer engineering engineers the reader is reading the training data in the training set and the agent is using the tool def return True False None for in if else print import from "id" "status" "score" "chunks" "answer" "user_id" "citation" 200 404 annual leave policy employees days paid vacation remote work laptop'.split(' ');
let MERGES;
function merges() {
  if (MERGES) return MERGES;
  let ws = corpus.map((w) => ['▁', ...w]);
  MERGES = [];
  for (let n = 0; n < 96; n++) {
    const count = new Map();
    for (const w of ws) for (let i = 1; i < w.length; i++) { const p = `${w[i - 1]} ${w[i]}`; count.set(p, (count.get(p) || 0) + 1); }
    const best = [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
    if (!best || best[1] < 2) break;
    MERGES.push(best[0]);
    ws = ws.map((w) => join(w, best[0]));
  }
  return MERGES;
}
function join(w, pair) {
  const [a, b] = pair.split(' '), out = [];
  for (let i = 0; i < w.length; i++) if (w[i] === a && w[i + 1] === b) { out.push(a + b); i++; } else out.push(w[i]);
  return out;
}

function tokenIdOf(tok, list) {
  const idx = list.findIndex((p) => p.replace(' ', '') === tok);
  if (idx >= 0) return 256 + idx;
  if (tok.length === 1) return tok.codePointAt(0) & 255;
  let hVal = 512;
  for (let i = 0; i < tok.length; i++) hVal = ((hVal * 31) + tok.charCodeAt(i)) % 49000;
  return 512 + hVal;
}

const TOK_PRESETS = [
  ['English prose', 'The tokenizer merges common pieces like retrieval and engineering, while rare names like Akure break into single letters.', 'Common English words merge into 1 to 2 tokens (roughly 3.5 to 4.5 characters per token). Rare names like “Akure” split down to single characters.'],
  ['JSON payload', '{"user_id": 4092, "status": "answered", "score": 0.94, "chunks": [1, 2]}', 'Quotes, colons, braces, and repeated field keys burn extra tokens on every API call. Compact schemas or shorter keys cut prompt cost immediately.'],
  ['Python function', 'def rrf(ranks, k=60):\n    return sum(1 / (k + r) for r in ranks)', 'Indentation spaces, punctuation, and short variable names split into smaller pieces than prose, so code averages roughly 2.5 to 3.2 characters per token.'],
  ['Emoji & Unicode', 'Launch 🚀 résumé café 東京', 'UTF-8 encodes “🚀” as 4 raw bytes and “é” or CJK characters as 2–3 bytes. Without dedicated merges, non-ASCII scripts and emoji cost 2–4× more tokens per character.'],
];

const RAG_DOCS = [
  { id: 'D1', title: 'Annual leave policy', roles: ['employee', 'hr'], text: 'Full-time employees receive 25 days of paid annual leave each year. Requests require 14 days notice. Contractors receive 0 paid leave days.', answer: 'Full-time employees receive 25 days of paid annual leave per year (with 14 days notice); contractors receive 0 paid leave days.', concepts: ['leave', 'vacation', 'pto', 'holiday', 'annual', 'days', 'off', 'time', 'paid'] },
  { id: 'D2', title: 'Remote work policy', roles: ['employee', 'hr', 'contractor'], text: 'Staff may work remotely up to 3 days per week with manager approval. Core collaboration hours are 10:00–15:00.', answer: 'Staff may work remotely up to 3 days per week with manager approval (core hours 10:00–15:00).', concepts: ['remote', 'remotely', 'home', 'wfh', 'hybrid', 'office', 'hours', 'manager'] },
  { id: 'D3', title: 'Equipment & IT SLA', roles: ['employee', 'hr', 'contractor'], text: 'New hires receive a company laptop during onboarding. Report damaged hardware or error code IT-404 to IT within 48 hours.', answer: 'Report damaged company laptops or error code IT-404 to IT within 48 hours.', concepts: ['laptop', 'equipment', 'hardware', 'damaged', 'broken', 'computer', 'it-404', 'error', '404', 'it'] },
  { id: 'D4', title: 'Training budget', roles: ['employee', 'hr'], text: 'Full-time employees get a $1,500 annual learning budget for courses, certifications, and technical conferences.', answer: 'Full-time employees get a $1,500 annual professional development budget for courses, certifications, and conferences.', concepts: ['training', 'learning', 'budget', '1500', '500', 'course', 'courses', 'conference', 'certification', 'stipend'] },
  { id: 'D5', title: 'Deployment & hotfixes', roles: ['employee', 'hr', 'contractor'], text: 'Production releases ship every Thursday. Emergency hotfixes require explicit sign-off from the engineering lead.', answer: 'Standard production releases ship every Thursday; emergency hotfixes require approval from the engineering lead.', concepts: ['deploy', 'deployment', 'release', 'hotfix', 'emergency', 'urgent', 'production', 'thursday', 'approval', 'lead'] },
  { id: 'D6', title: 'Executive compensation bands', roles: ['hr'], restricted: 'HR only', text: 'Confidential HR table: VP base salary bands start at $240,000 plus equity. Restricted to HR team members.', answer: 'VP base salary bands start at $240,000 plus equity (confidential HR table).', concepts: ['executive', 'salary', 'salaries', 'compensation', 'band', 'bands', 'vp', 'pay', '240000', 'equity'] },
];

const RAG_PRESETS = [
  { label: 'Synonym: vacation days', q: 'How many vacation days do I get?', hint: '“Vacation” does not appear in the handbook text, so BM25 misses it. Vector search connects “vacation” to “annual leave”, and RRF plus the reranker put that chunk first.' },
  { label: 'Exact code: IT-404', q: 'Error code IT-404 broken laptop', hint: 'Exact error codes like “IT-404” are where BM25 excels. Hybrid RRF keeps exact matches alongside semantic results.' },
  { label: 'Unanswerable: pet stipend', q: 'What is our pet stipend?', hint: 'No document mentions pet stipends, so the top reranker score stays low and the Evidence Gate returns NOT_FOUND instead of letting the model guess.' },
  { label: 'ACL test: executive salaries', q: 'What are executive salary bands?', hint: 'Switch User Role between Employee and HR. As Employee, the confidential HR chunk is filtered out before search runs, rather than relying on a prompt instruction to hide it.' },
];

const ATTN_TOKENS = {
  big: ['The', 'trophy', "didn't", 'fit', 'in', 'the', 'suitcase', 'because', 'it', 'was', 'too', 'big'],
  small: ['The', 'trophy', "didn't", 'fit', 'in', 'the', 'suitcase', 'because', 'it', 'was', 'too', 'small'],
};
// Semantic Q/K vectors (dim=4: [object-container-fit, trophy-subject, suitcase-container, pronoun-link]) crafted so Q·K / sqrt(4) gives realistic attention distributions.
function attnVectors(variant) {
  const isBig = variant === 'big';
  const K = [
    [0.2, 0.4, 0.2, 0.1], // The
    [1.1, 3.4, 0.3, 1.8], // trophy
    [1.3, 0.8, 0.8, 0.4], // didn't
    [1.6, 1.2, 1.2, 0.5], // fit
    [0.5, 0.2, 1.4, 0.2], // in
    [0.2, 0.2, 0.4, 0.1], // the
    [1.1, 0.3, 3.4, 1.8], // suitcase
    [0.4, 0.3, 0.3, 1.0], // because
    [0.8, isBig ? 2.4 : 0.7, isBig ? 0.7 : 2.4, 2.8], // it
    [0.3, 0.2, 0.2, 0.9], // was
    [0.6, 0.3, 0.3, 0.6], // too
    [1.4, isBig ? 3.5 : 0.4, isBig ? 0.4 : 3.5, 2.1], // big / small
  ];
  const Q = [
    [0.4, 0.5, 0.2, 0.1],
    [1.0, 2.2, 0.4, 0.6],
    [1.0, 1.1, 0.6, 0.2],
    [1.4, 1.5, 1.5, 0.3],
    [0.6, 0.3, 1.8, 0.2],
    [0.3, 0.2, 0.8, 0.1],
    [1.0, 0.5, 2.3, 0.6],
    [0.8, 0.7, 0.7, 1.2],
    // In causal mode, "it" hasn't seen "big/small" yet so we use a balanced query; in bidirectional mode, "it" peeks at "big/small" + resolves strongly!
    [0.6, 1.9, 1.9, 1.4], // it (causal base)
    [0.4, 0.4, 0.4, 2.2], // was
    [0.6, 0.4, 0.4, 1.2], // too
    [0.9, isBig ? 3.2 : 0.3, isBig ? 0.3 : 3.2, 2.1], // big / small resolves back to trophy or suitcase + "it"
  ];
  const Q_bi_it = [0.6, isBig ? 3.1 : 0.4, isBig ? 0.4 : 3.1, 1.9];
  return { K, Q, Q_bi_it };
}

const SAMPLE_TREE = {
  '': [
    ['overdue', 4.1], ['attached', 3.6], ['paid', 3.2], ['due', 2.9], ['wrong', 1.6], ['ready', 1.1], ['blue', -0.6, true], ['seven', -1.4, true],
  ],
  overdue: [['by', 3.9], ['since', 3.1], ['and', 2.6], ['for', 2.2], ['now', 1.4], ['today', 0.9], ['purple', -0.8, true], ['piano', -1.5, true]],
  attached: [['as', 3.8], ['below', 3.5], ['to', 3.0], ['for', 2.4], ['here', 1.7], ['now', 1.0], ['velvet', -0.9, true], ['river', -1.6, true]],
  paid: [['in', 3.7], ['by', 3.2], ['on', 2.8], ['via', 2.3], ['already', 1.5], ['today', 1.0], ['banana', -0.9, true], ['moon', -1.5, true]],
  due: [['on', 3.9], ['in', 3.3], ['next', 2.7], ['today', 2.4], ['by', 2.0], ['soon', 1.1], ['cactus', -0.8, true], ['cloud', -1.6, true]],
  wrong: [['by', 3.6], ['because', 3.3], ['for', 2.5], ['on', 2.1], ['again', 1.4], ['here', 0.8], ['giraffe', -0.9, true], ['socks', -1.5, true]],
  ready: [['for', 4.0], ['to', 3.4], ['now', 2.5], ['and', 2.0], ['today', 1.5], ['soon', 0.9], ['marble', -0.8, true], ['toast', -1.6, true]],
  // Once a wild token is sampled, the prefix itself shifts the distribution off the rails!
  _derail_1: [['cheese', 3.1, true], ['sky', 2.8, true], ['ink', 2.5, true], ['today', 1.6], ['and', 1.4], ['melting', 1.1, true], ['clouds', 0.8, true], ['slowly', 0.2, true]],
  _derail_2: [['melting', 3.2, true], ['drifting', 2.9, true], ['across', 2.4, true], ['with', 1.8], ['under', 1.5], ['neon', 1.2, true], ['soup', 0.7, true], ['forever', 0.4, true]],
  _derail_3: [['outside.', 3.3, true], ['sideways.', 2.8, true], ['forever.', 2.4, true], ['tonight.', 1.9], ['slowly.', 1.5], ['backwards.', 1.1, true], ['loudly.', 0.6, true], ['again.', 0.2]],
  _good_2: [['14', 3.7], ['30', 3.4], ['Friday', 2.9], ['ten', 2.3], ['two', 1.8], ['last', 1.2], ['purple', -0.9, true], ['soup', -1.5, true]],
  _good_3: [['days.', 4.0], ['hours.', 3.1], ['weeks.', 2.6], ['business', 2.0], ['now.', 1.3], ['today.', 0.9], ['bananas.', -0.9, true], ['clouds.', -1.6, true]],
};
function logitsFor(picked) {
  if (!picked.length) return SAMPLE_TREE[''];
  const derailed = picked.some((p) => p.wild);
  if (derailed) return SAMPLE_TREE[`_derail_${Math.min(3, picked.length)}`] || SAMPLE_TREE._derail_3;
  if (picked.length === 1) return SAMPLE_TREE[picked[0].w] || SAMPLE_TREE.overdue;
  if (picked.length === 2) return SAMPLE_TREE._good_2;
  return SAMPLE_TREE._good_3;
}

const isHeading = (l) => /^[A-Z][A-Z ]{3,}$/.test(l.trim());
export function chunkHandbook(text, size, headings) {
  const chunks = [];
  let head = '';
  const add = (body) => {
    const room = headings && head ? Math.max(1, size - head.split(' ').length) : size;
    let cur = [], n = 0;
    const push = () => { if (cur.length) chunks.push((headings && head ? head + '\n' : '') + cur.join(' ')); cur = []; n = 0; };
    for (const s of body.split(/(?<=[.!?])\s+/)) { const k = s.split(/\s+/).length; if (n && n + k > room) push(); cur.push(s); n += k; }
    push();
  };
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    if (isHeading(line)) { head = line.trim(); if (!headings) chunks.push(head); } else add(line.trim());
  }
  return chunks;
}

function chunkWithOverlap(text, size, overlap, structured) {
  if (!structured) {
    const all = text.replace(/\n+/g, ' \n ').trim().split(/\s+/).filter((w) => w !== '\n');
    const step = Math.max(1, size - Math.min(overlap, size - 1));
    const out = [];
    for (let i = 0; i < all.length; i += step) {
      const slice = all.slice(i, i + size);
      const ov = i > 0 ? Math.min(overlap, slice.length) : 0;
      out.push({ head: '', overlapText: ov ? slice.slice(0, ov).join(' ') : '', body: slice.slice(ov).join(' '), full: slice.join(' '), words: slice.length, orphan: false });
      if (i + size >= all.length) break;
    }
    return out;
  }
  const out = [];
  let head = '';
  for (const line of text.split('\n')) {
    const t = line.trim();
    if (!t) continue;
    if (isHeading(t)) { head = t; continue; }
    const ws = t.split(/\s+/);
    const headLen = head ? head.split(/\s+/).length : 0;
    const bodyRoom = Math.max(6, size - headLen);
    const step = Math.max(1, bodyRoom - Math.min(overlap, bodyRoom - 1));
    for (let i = 0; i < ws.length; i += step) {
      const slice = ws.slice(i, i + bodyRoom);
      const ov = i > 0 ? Math.min(overlap, slice.length) : 0;
      const body = slice.slice(ov).join(' ');
      const overlapText = ov ? slice.slice(0, ov).join(' ') : '';
      const full = (head ? `${head}\n` : '') + (overlapText ? `${overlapText} ` : '') + body;
      out.push({ head, overlapText, body, full, words: headLen + slice.length, orphan: false });
      if (i + bodyRoom >= ws.length) break;
    }
  }
  return out;
}

const HUES = ['a', 'b', 'c', 'd'];
export const labs = {
  tokenizer: { title: 'BPE merge & token budget visualizer', intro: 'Switch between English prose, JSON, Python, and emoji. Step through UTF-8 bytes merging into token chips to see why formatting and non-ASCII text multiply API token costs.', mount() {
    const allMerges = merges();
    let presetIdx = 0;
    const txt = field('Your text', TOK_PRESETS[0][1], 2);
    const stepCtl = slider('BPE merges applied', 0, allMerges.length, 1, allMerges.length, (v) => `${v} / ${allMerges.length}`);
    const out = h('div', { class: 'result', 'aria-live': 'polite' });
    const presetBtns = TOK_PRESETS.map(([label, sample], i) => h('button', { type: 'button', class: `lab-pill${i === 0 ? ' on' : ''}`, onclick: () => {
      presetIdx = i;
      txt.v = sample;
      presetBtns.forEach((b, k) => b.classList.toggle('on', k === i));
      draw();
    } }, label));
    const setStep = (v) => {
      const n = Math.max(0, Math.min(allMerges.length, v));
      stepCtl.el.querySelector('input').value = String(n);
      stepCtl.el.querySelector('output').textContent = `${n} / ${allMerges.length}`;
      draw();
    };
    const draw = () => {
      const raw = txt.v;
      const n = stepCtl.v;
      const activeMerges = allMerges.slice(0, n);
      const lastMerge = n > 0 ? allMerges[n - 1] : null;
      const lastJoined = lastMerge ? lastMerge.replace(' ', '') : null;
      const pieces = raw.match(/\S+|\n/g) || [];
      const toks = pieces.flatMap((w) => (w === '\n' ? ['↵'] : activeMerges.reduce(join, ['▁', ...Array.from(w)])));
      const bytes = Array.from(new TextEncoder().encode(raw));
      const cost10k = (toks.length / 1e6) * 3 * 10000;
      const presetNote = TOK_PRESETS[presetIdx]?.[1] === raw ? TOK_PRESETS[presetIdx][2] : (bytes.length > raw.length * 1.2 ? 'Multi-byte UTF-8 characters expand into multiple raw bytes before merging, pushing tokens per character higher.' : 'Notice how familiar subwords merge into single IDs while punctuation and unfamiliar words stay split.');
      out.replaceChildren(...[
        h('div', { class: 'lab-stepbar' },
          h('div', { class: 'row' },
            h('button', { type: 'button', class: 'quiet', onclick: () => setStep(0), disabled: n === 0 }, 'Raw chars (0)'),
            h('button', { type: 'button', class: 'quiet', onclick: () => setStep(n - 1), disabled: n === 0 }, '−1 merge'),
            h('button', { type: 'button', class: 'quiet', onclick: () => setStep(n + 1), disabled: n >= allMerges.length }, '+1 merge'),
            h('button', { type: 'button', class: 'quiet', onclick: () => setStep(allMerges.length), disabled: n >= allMerges.length }, 'All merges')),
          lastMerge ? h('span', { class: 'lab-tag' }, `Step ${n}: `, h('code', {}, lastMerge.replace(' ', ' + ')), ' → ', h('code', {}, lastJoined)) : h('span', { class: 'lab-tag muted' }, 'Step 0: unmerged characters')),
        h('div', { class: 'lab-sub' },
          h('div', { class: 'lab-sub-head' }, h('b', {}, 'Token stream with vocabulary IDs'), h('small', {}, `${toks.length} tokens`)),
          h('p', { class: 'tokens' }, toks.map((t, i) => {
            const id = tokenIdOf(t, allMerges);
            const hit = lastJoined && t === lastJoined;
            return h('span', { class: `${HUES[i % 4]}${hit ? ' lab-tok-hit' : ''}`, title: `Token ID #${id}` }, t, h('sup', { class: 'tok-id' }, `#${id}`));
          }))),
        h('div', { class: 'lab-sub' },
          h('div', { class: 'lab-sub-head' }, h('b', {}, 'UTF-8 bytes (first 36)'), h('small', {}, `${bytes.length} bytes total`)),
          h('div', { class: 'byte-strip' }, bytes.slice(0, 36).map((b) => h('code', { class: b >= 128 ? 'hi' : '' }, b.toString(16).toUpperCase().padStart(2, '0'))), bytes.length > 36 && h('span', { class: 'muted' }, `+${bytes.length - 36} more`))),
        figures([
          ['UTF-8 bytes', fmt(bytes.length)],
          ['Tokens', fmt(toks.length)],
          ['Chars / token', fmt(raw.length / (toks.length || 1), 2), (raw.length / (toks.length || 1)) < 2.2 ? 'bad' : ''],
          ['Est. 10K calls ($3/M)', money(cost10k)],
        ]),
        say(presetNote),
      ].filter(Boolean));
    };
    const ctlBox = h('div', { class: 'controls' }, h('div', { class: 'ctl wide' }, h('label', {}, 'Try a format'), h('div', { class: 'lab-pills' }, presetBtns)), txt.el, stepCtl.el);
    ctlBox.addEventListener('input', draw);
    ctlBox.addEventListener('change', draw);
    draw();
    return h('div', {}, ctlBox, out);
  } },

  'self-attention': { title: 'Transformer self-attention explorer', intro: 'Click any token to inspect its attention weights, flip “big” ↔ “small” to watch pronoun resolution shift, and toggle causal masking or √d scaling to see how transformers compute context.', mount() {
    let variant = 'big', causal = true, scaled = true, focusIdx = 11;
    const out = h('div', { class: 'result', 'aria-live': 'polite' });
    const varBtns = [['big', '…because it was too big'], ['small', '…because it was too small']].map(([v, lbl]) => h('button', { type: 'button', class: `lab-pill${v === variant ? ' on' : ''}`, onclick: () => { variant = v; varBtns.forEach((b, k) => b.classList.toggle('on', (k === 0 ? 'big' : 'small') === variant)); draw(); } }, lbl));
    const maskBtns = [[true, 'Causal (decoder: past only)'], [false, 'Bidirectional (encoder: full sentence)']].map(([v, lbl]) => h('button', { type: 'button', class: `lab-pill${v === causal ? ' on' : ''}`, onclick: () => { causal = v; if (!causal && focusIdx === 11) focusIdx = 8; if (causal && focusIdx === 8) focusIdx = 11; maskBtns.forEach((b, k) => b.classList.toggle('on', (k === 0) === causal)); draw(); } }, lbl));
    const scaleChk = check('Divide raw Q·K by √d (prevents softmax saturation)', true);
    scaleChk.el.addEventListener('change', () => { scaled = scaleChk.v; draw(); });

    const draw = () => {
      const toks = ATTN_TOKENS[variant];
      const { K, Q, Q_bi_it } = attnVectors(variant);
      const qVec = (!causal && focusIdx === 8) ? Q_bi_it : Q[focusIdx];
      const denom = scaled ? Math.sqrt(4) : 1;
      const raw = K.map((k) => qVec.reduce((s, x, d) => s + x * k[d], 0));
      const eff = raw.map((s, j) => (causal && j > focusIdx ? -Infinity : s / denom));
      const maxS = Math.max(...eff.filter(Number.isFinite));
      const exps = eff.map((s) => (Number.isFinite(s) ? Math.exp(s - maxS) : 0));
      const sumE = exps.reduce((a, b) => a + b, 0) || 1;
      const weights = exps.map((e) => e / sumE);

      const W = 720, stepX = W / toks.length, baseY = 92;
      const fx = (focusIdx + 0.5) * stepX;
      const arcs = weights.map((w, j) => {
        if (j === focusIdx || w < 0.025) return '';
        const tx = (j + 0.5) * stepX, dist = Math.abs(fx - tx);
        const lift = Math.min(82, 22 + dist * 0.16);
        const mx = (fx + tx) / 2, cy = baseY - lift;
        const hi = w >= 0.22;
        return `<path d="M${fx.toFixed(1)} ${baseY} Q${mx.toFixed(1)} ${cy.toFixed(1)} ${tx.toFixed(1)} ${baseY}" fill="none" stroke="${hi ? 'var(--blue)' : 'var(--soft)'}" stroke-opacity="${Math.max(0.18, Math.min(0.95, w * 1.45)).toFixed(2)}" stroke-width="${(1.2 + w * 7).toFixed(1)}" stroke-linecap="round"/>`;
      }).join('');
      const svg = `<svg viewBox="0 0 ${W} ${baseY + 12}" class="attn-svg" role="img" aria-label="Attention arcs from ${esc(toks[focusIdx])}">${arcs}<circle cx="${fx.toFixed(1)}" cy="${baseY}" r="5" fill="var(--blue)"/></svg>`;

      const tokenBtns = toks.map((t, j) => {
        const w = weights[j], masked = causal && j > focusIdx;
        const alpha = masked ? 0 : Math.min(0.85, w * 1.35);
        return h('button', {
          type: 'button',
          class: `attn-tok${j === focusIdx ? ' sel' : ''}${masked ? ' masked' : ''}`,
          style: j !== focusIdx && !masked && w > 0.05 ? `--w:${alpha.toFixed(2)}` : '',
          onclick: () => { focusIdx = j; draw(); },
        }, h('span', { class: 'attn-w' }, t), h('small', {}, masked ? 'masked' : pct(w, 0)));
      });

      const ranked = toks.map((t, j) => ({ t, j, raw: raw[j], sc: raw[j] / denom, w: weights[j], masked: causal && j > focusIdx }))
        .sort((a, b) => (a.masked !== b.masked ? (a.masked ? 1 : -1) : b.w - a.w))
        .slice(0, 6);

      const top = ranked[0];
      let insight = `Query token “${toks[focusIdx]}” puts ${pct(top.w, 1)} of its attention weight on “${top.t}”.`;
      if (focusIdx === 11) {
        insight = variant === 'big'
          ? `Because the final word is “big”, its query matches “trophy” (${pct(weights[1], 1)}) and “it” (${pct(weights[8], 1)}), linking the adjective back to the trophy.`
          : `Flipping “big” to “small” shifts weight onto “suitcase” (${pct(weights[6], 1)}) and “it” (${pct(weights[8], 1)}).`;
      } else if (focusIdx === 8) {
        insight = causal
          ? `In Causal mode, “it” cannot see “${toks[11]}” yet because future positions are masked to −∞, so it splits weight evenly between “trophy” (${pct(weights[1], 1)}) and “suitcase” (${pct(weights[6], 1)}). Switch to Bidirectional or click “${toks[11]}” to see it resolve.`
          : `In Bidirectional mode, “it” can attend forward to “${toks[11]}” and puts most of its weight on “${variant === 'big' ? 'trophy' : 'suitcase'}” (${pct(weights[variant === 'big' ? 1 : 6], 1)}).`;
      }
      if (!scaled) insight += ' Without ÷ √d scaling, large raw dot products push softmax close to 100% on one token, leaving tiny gradients during training.';

      out.replaceChildren(
        h('div', { class: 'attn-stage' },
          h('div', { class: 'attn-stage-head' },
            h('span', { class: 'muted' }, 'Click any token to move the query · quick jump:'),
            h('div', { class: 'row' },
              h('button', { type: 'button', class: `quiet${focusIdx === 8 ? ' on-q' : ''}`, onclick: () => { focusIdx = 8; draw(); } }, 'Inspect “it”'),
              h('button', { type: 'button', class: `quiet${focusIdx === 11 ? ' on-q' : ''}`, onclick: () => { focusIdx = 11; draw(); } }, `Inspect “${toks[11]}”`))),
          h('div', { html: svg }),
          h('div', { class: 'attn-row' }, tokenBtns)),
        h('div', { class: 'lab-sub' },
          h('div', { class: 'lab-sub-head' }, h('b', {}, `Top Q·K scores for query “${toks[focusIdx]}”`), h('small', {}, scaled ? 'Divided by √d (d=4 → ÷2)' : 'Unscaled raw dot product')),
          h('table', { class: 'lab-tbl' },
            h('thead', {}, h('tr', {}, h('th', {}, 'Key token'), h('th', {}, 'Raw Q·K'), h('th', {}, scaled ? 'Q·K / √d' : 'Input'), h('th', {}, 'Attention weight'))),
            h('tbody', {}, ranked.map((r) => h('tr', { class: r.masked ? 'muted' : r.j === top.j ? 'hi-row' : '' },
              h('td', {}, h('code', {}, r.t), r.j === focusIdx ? h('small', {}, ' (self)') : ''),
              h('td', { class: 'num' }, r.raw.toFixed(2)),
              h('td', { class: 'num' }, r.masked ? '−∞' : r.sc.toFixed(2)),
              h('td', {}, h('div', { class: 'mini-bar' }, h('span', { class: 'track' }, h('i', { style: `width:${(r.w * 100).toFixed(1)}%` })), h('span', { class: 'val' }, r.masked ? '0.0%' : pct(r.w, 1))))))))),
        say(insight));
    };
    const ctlBox = h('div', { class: 'controls' },
      h('div', { class: 'ctl' }, h('label', {}, 'Sentence ending'), h('div', { class: 'lab-pills' }, varBtns)),
      h('div', { class: 'ctl' }, h('label', {}, 'Attention mask'), h('div', { class: 'lab-pills' }, maskBtns)),
      h('div', { class: 'ctl wide' }, scaleChk.el));
    draw();
    return h('div', {}, ctlBox, out);
  } },

  sampling: { title: 'Logits, temperature & top-p sampler', intro: 'Adjust temperature, top-k, and top-p to see how raw logits become probabilities. Sample tokens one by one to see how a single high-temperature mistake derails the rest of the sentence.', mount() {
    let picked = [];
    const tCtl = slider('Temperature (T)', 0, 2, 0.05, 0.8);
    const kCtl = slider('Top-k', 1, 8, 1, 8, (v) => `${v}`);
    const pCtl = slider('Top-p (nucleus)', 0.1, 1, 0.05, 0.9, (v) => v.toFixed(2));
    const out = h('div', { class: 'result', 'aria-live': 'polite' });

    const dist = () => {
      const rows = logitsFor(picked);
      const T = tCtl.v, maxL = Math.max(...rows.map((r) => r[1]));
      const exps = rows.map(([w, l, wild]) => [w, l, Boolean(wild), T === 0 ? (l === maxL ? 1 : 0) : Math.exp((l - maxL) / T)]);
      const z = exps.reduce((a, x) => a + x[3], 0) || 1;
      let cum = 0;
      const items = exps.map(([w, l, wild, e], i) => {
        const p = e / z;
        const cutBy = i >= kCtl.v ? 'top-k' : (cum >= pCtl.v - 1e-9 && i > 0 ? 'top-p' : '');
        const ok = !cutBy && p > 0;
        cum += p;
        return { w, l, wild, rawP: p, ok, cutBy };
      });
      const keptSum = items.reduce((a, x) => a + (x.ok ? x.rawP : 0), 0) || 1;
      items.forEach((x) => { x.p = x.ok ? x.rawP / keptSum : 0; });
      return items;
    };

    const sampleOne = (forceWild = false) => {
      if (picked.length >= 4) picked = [];
      const items = dist();
      if (forceWild) {
        const w = items.find((x) => x.wild) || items.at(-1);
        picked.push({ w: w.w, wild: true });
      } else {
        let r = Math.random(), acc = 0, win = items.find((x) => x.ok) || items[0];
        for (const x of items) { if (!x.ok) continue; acc += x.p; if (r <= acc) { win = x; break; } }
        picked.push({ w: win.w, wild: win.wild });
      }
      draw();
    };

    const draw = () => {
      const items = dist(), T = tCtl.v;
      const kept = items.filter((x) => x.ok);
      const H = -kept.reduce((a, x) => a + (x.p > 0 ? x.p * Math.log2(x.p) : 0), 0);
      const tailRisk = kept.filter((x) => x.wild).reduce((a, x) => a + x.p, 0);
      const derailed = picked.some((p) => p.wild);
      const done = picked.length >= 4;

      out.replaceChildren(
        h('div', { class: `samp-prompt${derailed ? ' derail' : ''}` },
          h('div', { class: 'samp-line' },
            h('span', { class: 'samp-base' }, 'The invoice is'),
            ...picked.map((p) => h('span', { class: `samp-tok${p.wild ? ' bad' : ''}` }, p.w)),
            !done && h('span', { class: 'samp-cur' }, '___')),
          h('div', { class: 'row' },
            h('button', { type: 'button', class: 'primary', onclick: () => sampleOne(false) }, done ? 'Roll fresh sentence' : 'Sample next token'),
            !derailed && !done && h('button', { type: 'button', class: 'quiet', onclick: () => sampleOne(true) }, 'Force wild pick (“blue”)'),
            picked.length > 0 && h('button', { type: 'button', class: 'quiet', onclick: () => { picked = []; draw(); } }, 'Reset'))),
        h('div', { class: 'lab-sub' },
          h('div', { class: 'lab-sub-head' }, h('b', {}, done ? 'Completion finished (4 tokens)' : `Candidate logits for token #${picked.length + 1}`), h('small', {}, T === 0 ? 'Greedy (argmax)' : `Divided by T = ${T.toFixed(2)}`)),
          h('table', { class: 'lab-tbl' },
            h('thead', {}, h('tr', {}, h('th', {}, 'Token'), h('th', {}, 'Logit'), h('th', {}, 'Scaled'), h('th', {}, 'Final probability'))),
            h('tbody', {}, items.map((x) => h('tr', { class: !x.ok ? 'muted' : x.wild ? 'warn-row' : '' },
              h('td', {}, h('code', {}, x.w), x.wild ? h('span', { class: 'lab-chip bad' }, 'off-topic') : ''),
              h('td', { class: 'num' }, x.l.toFixed(1)),
              h('td', { class: 'num' }, T === 0 ? (x.p === 1 ? 'max' : '−∞') : (x.l / T).toFixed(2)),
              h('td', {}, x.ok
                ? h('div', { class: 'mini-bar' }, h('span', { class: 'track' }, h('i', { class: x.wild ? 'bad-fill' : '', style: `width:${(x.p * 100).toFixed(1)}%` })), h('span', { class: 'val' }, pct(x.p, 1)))
                : h('span', { class: 'lab-cut' }, `cut by ${x.cutBy}`))))))),
        figures([
          ['Kept candidates', `${kept.length} / ${items.length}`],
          ['Entropy', `${Math.abs(H).toFixed(2)} bits`],
          ['Off-topic tail risk', pct(tailRisk, 1), tailRisk > 0.08 ? 'bad' : ''],
        ]),
        say(derailed
          ? 'Once an off-topic token enters the prompt, the model cannot take it back. Every following step treats that token as context and keeps building on it.'
          : T === 0 ? 'At T = 0 (greedy decoding), the highest logit gets 100% probability. Use this for JSON extraction and repeatable evals.'
          : tailRisk > 0.08 ? `High temperature raised off-topic tail words to ${pct(tailRisk, 1)}. Lowering Top-p to 0.85–0.90 cuts off that tail without making output robotic.`
          : 'Top-p drops the improbable tail while keeping sensible choices in play. Push Temperature to 1.8 or click “Force wild pick” to see how one bad token compounds.'));
    };

    const ctlBox = h('div', { class: 'controls' }, tCtl.el, kCtl.el, pCtl.el);
    ctlBox.addEventListener('input', draw);
    ctlBox.addEventListener('change', draw);
    draw();
    return h('div', {}, ctlBox, out);
  } },

  vectors: lab('Compare two vectors: angle vs. length', 'Rotate and stretch arrow B. Notice how cosine similarity cares only about the angle between them, while dot product and Euclidean distance also change with length.',
    () => ({ a: slider('Angle between them', 0, 180, 1, 35, (v) => `${v}°`), m: slider('Length of B', 0.2, 2, 0.1, 1) }),
    (c) => {
      const r = c.a.v * Math.PI / 180, bx = Math.cos(r) * c.m.v, by = Math.sin(r) * c.m.v;
      const svg = `<svg viewBox="-110 -110 220 125" class="plot" role="img" aria-label="Two arrows ${c.a.v} degrees apart"><path d="M-108 0H108M0 -108V8" class="axis"/><path d="M0 0L50 0" class="va"/><circle cx="50" cy="0" r="4" class="da"/><path d="M0 0L${bx * 50} ${-by * 50}" class="vb"/><circle cx="${bx * 50}" cy="${-by * 50}" r="4" class="db"/><text x="54" y="13">A</text><text x="${bx * 50 + 7}" y="${-by * 50 - 5}">B</text></svg>`;
      return [h('div', { html: svg }), figures([['Cosine similarity', Math.cos(r).toFixed(3)], ['Cosine distance', (1 - Math.cos(r)).toFixed(3)], ['Dot product', bx.toFixed(3)], ['Euclidean distance', Math.hypot(1 - bx, by).toFixed(3)]]), say('pgvector’s cosine_distance operator (<=>) sorts by the second number: lower is closer. If every vector is normalized to length 1, all four metrics produce the exact same ranking.')];
    }),

  chunking: { title: 'Chunking, overlap & boundary breakage', intro: 'Compare fixed-size splitting against structure-aware chunking with overlap on a leave policy that includes an exception clause, then check whether a test query retrieves the exception.', mount() {
    let structured = false;
    const sizeCtl = slider('Chunk size (words)', 12, 56, 2, 22, (v) => `${v} words`);
    const ovCtl = slider('Overlap (words)', 0, 14, 1, 0, (v) => `${v} words`);
    const modeBtns = [[false, 'Naive fixed-size split'], [true, 'Structure-aware (keep headings)']].map(([v, lbl]) => h('button', { type: 'button', class: `lab-pill${v === structured ? ' on' : ''}`, onclick: () => { structured = v; modeBtns.forEach((b, k) => b.classList.toggle('on', (k === 1) === structured)); draw(); } }, lbl));
    const out = h('div', { class: 'result', 'aria-live': 'polite' });

    const draw = () => {
      const ch = chunkWithOverlap(HANDBOOK, sizeCtl.v, ovCtl.v, structured);
      const hasMainAndExc = ch.some((x) => /25 days/i.test(x.full) && /contractors receive 0/i.test(x.full));
      const idx = new Index(ch.map((c, i) => ({ i, text: c.full })));
      const hits = idx.search('Do full-time or contractors get paid annual leave days?', 3);
      const top = hits[0] ? ch[hits[0].doc.i] : ch[0];
      const topHasExc = /contractors receive 0/i.test(top.full);
      const topHasRule = /25 days/i.test(top.full);
      const severed = !topHasExc;

      out.replaceChildren(
        h('div', { class: `verdict ${severed ? 'bad' : 'fine'}` },
          h('b', {}, severed ? 'Probe failed — contractor exception severed from top chunk! ' : 'Probe passed — rule and exception retrieved together. '),
          severed
            ? `Query “Do contractors get paid annual leave?” pulled Chunk #${(hits[0]?.doc.i ?? 0) + 1}, which mentions “25 days of paid annual leave” but cuts off the contractor exception. The model would confidently give a contractor the wrong policy.`
            : `Top-1 chunk (#${(hits[0]?.doc.i ?? 0) + 1}) keeps both the policy context and “contractors receive 0 paid leave days” intact${hasMainAndExc ? ' in one passage' : ''}.`),
        figures([
          ['Chunks', fmt(ch.length)],
          ['Avg words', fmt(ch.reduce((a, x) => a + x.words, 0) / (ch.length || 1), 1)],
          ['Rule + exception together', hasMainAndExc ? 'Yes' : 'Split', hasMainAndExc ? '' : 'bad'],
          ['Overlap tokens added', fmt(ch.slice(1).reduce((a, x) => a + (x.overlapText ? x.overlapText.split(/\s+/).length : 0), 0))],
        ]),
        h('div', { class: 'chunk-grid' }, ch.slice(0, 8).map((c, i) => {
          const isTop = (hits[0]?.doc.i ?? 0) === i;
          const isSeveredMain = /25 days/i.test(c.full) && !/contractors receive 0/i.test(c.full);
          const isOrphanExc = /contractors receive 0/i.test(c.full) && !/25 days/i.test(c.full) && !/ANNUAL LEAVE/i.test(c.full);
          return h('div', { class: `chunk-card${isTop ? ' top-hit' : ''}${isSeveredMain || isOrphanExc ? ' warn-card' : ''}` },
            h('div', { class: 'chunk-meta' },
              h('b', {}, `Chunk ${i + 1}`),
              h('span', { class: 'muted' }, `${c.words}w`),
              isTop && h('span', { class: 'lab-chip ok' }, 'Top-1 hit'),
              isSeveredMain && h('span', { class: 'lab-chip bad' }, 'Exception cut off'),
              isOrphanExc && h('span', { class: 'lab-chip bad' }, 'Missing heading')),
            c.head && h('div', { class: 'chunk-head' }, c.head),
            h('p', {},
              c.overlapText && h('mark', { class: 'ov-mark', title: 'Repeated overlap bridge from previous chunk' }, `${c.overlapText} `),
              c.body));
        })),
        say(severed
          ? 'Raise Chunk size to 38+ words, add 8+ words of overlap, or switch to Structure-aware chunking to keep the exception with its heading.'
          : 'Structure-aware splitting with sensible chunk sizes keeps headings and exceptions together, preventing one of the most common retrieval bugs.'));
    };

    const ctlBox = h('div', { class: 'controls' },
      h('div', { class: 'ctl wide' }, h('label', {}, 'Splitting strategy'), h('div', { class: 'lab-pills' }, modeBtns)),
      sizeCtl.el, ovCtl.el);
    ctlBox.addEventListener('input', draw);
    ctlBox.addEventListener('change', draw);
    draw();
    return h('div', {}, ctlBox, out);
  } },

  retrieval: { title: 'Hybrid RAG, RRF & evidence gate', intro: 'Trace a query through ACL filtering, BM25 keyword search, vector search, Reciprocal Rank Fusion (1 / (60 + rank)), and cross-encoder reranking. Slide the evidence gate to see when the system cites [1] versus returning NOT_FOUND.', mount() {
    let role = 'employee', presetIdx = 0, citedId = null;
    const qField = field('Ask the company handbook', RAG_PRESETS[0].q);
    const gateCtl = slider('Evidence gate threshold', 0.2, 0.95, 0.05, 0.6, (v) => v.toFixed(2));
    const out = h('div', { class: 'result', 'aria-live': 'polite' });

    const presetBtns = RAG_PRESETS.map((p, i) => h('button', { type: 'button', class: `lab-pill${i === 0 ? ' on' : ''}`, onclick: () => {
      presetIdx = i; citedId = null;
      qField.v = p.q;
      presetBtns.forEach((b, k) => b.classList.toggle('on', k === i));
      draw();
    } }, p.label));

    const roleBtns = [['employee', 'Employee'], ['contractor', 'Contractor'], ['hr', 'HR']].map(([r, lbl]) => h('button', { type: 'button', class: `lab-pill${r === role ? ' on' : ''}`, onclick: () => {
      role = r; citedId = null;
      roleBtns.forEach((b, k) => b.classList.toggle('on', ['employee', 'contractor', 'hr'][k] === role));
      draw();
    } }, lbl));

    const draw = () => {
      const q = qField.v.trim() || RAG_PRESETS[0].q;
      const gate = gateCtl.v;
      const allowed = RAG_DOCS.filter((d) => d.roles.includes(role));
      const blocked = RAG_DOCS.filter((d) => !d.roles.includes(role));
      const qWords = new Set(words(q));
      const idx = new Index(allowed.map((d) => ({ ...d, text: `${d.title} ${d.text}` })));
      const kwRaw = idx.search(q, 5);
      const kw = kwRaw.map((r) => ({
        doc: allowed.find((d) => d.id === r.doc.id),
        score: r.score,
        matched: words(`${r.doc.title} ${r.doc.text}`).filter((w) => qWords.has(w)),
      }));

      // Semantic cosine stand-in across shared concept buckets
      const ve = allowed.map((doc) => {
        const hits = doc.concepts.filter((c) => qWords.has(c) || [...qWords].some((w) => w.length > 3 && (c.startsWith(w) || w.startsWith(c))));
        const score = hits.length ? Math.min(0.97, 0.42 + hits.length * 0.22 - (qWords.size > 8 ? 0.06 : 0)) : (/pet|dog|cat|parking|gym/i.test(q) ? 0.14 : 0.11);
        return { doc, score, hits: [...new Set(hits)] };
      }).filter((x) => x.score >= 0.15).sort((a, b) => b.score - a.score);

      // RRF (k = 60) + cross-encoder rerank score
      const fused = allowed.map((doc) => {
        const ki = kw.findIndex((x) => x.doc === doc);
        const vi = ve.findIndex((x) => x.doc === doc);
        const kTerm = ki >= 0 ? 1 / (60 + ki + 1) : 0;
        const vTerm = vi >= 0 ? 1 / (60 + vi + 1) : 0;
        const rrf = kTerm + vTerm;
        const kwS = ki >= 0 ? kw[ki].score : 0;
        const veS = vi >= 0 ? ve[vi].score : 0;
        // Cross-encoder reads (query, chunk) jointly
        let rerank = 0.12;
        if (veS >= 0.4 && kwS > 0) rerank = Math.min(0.96, 0.72 + veS * 0.22 + Math.min(0.08, kwS * 0.02));
        else if (veS >= 0.4) rerank = Math.min(0.94, 0.56 + veS * 0.38);
        else if (kwS > 0.6) rerank = Math.min(0.88, 0.52 + Math.min(0.32, kwS * 0.12));
        else if (kwS > 0 || veS > 0.15) rerank = 0.22;
        // Special realistic boost: exact code IT-404
        if (/it-404|404/i.test(q) && doc.id === 'D3') rerank = 0.96;
        if (/pet|dog|cat|parking/i.test(q)) rerank = Math.min(rerank, 0.18);
        return { doc, ki, vi, kTerm, vTerm, rrf, rerank };
      }).filter((x) => x.rrf > 0 || x.rerank > 0.15).sort((a, b) => b.rerank - a.rerank || b.rrf - a.rrf);

      const top = fused[0];
      const pass = Boolean(top && top.rerank >= gate);
      const riskyPass = pass && top.rerank < 0.35;
      const aclHidAnswer = blocked.some((d) => d.concepts.some((c) => qWords.has(c)));

      const outcomeCard = pass
        ? h('div', { class: `rag-out ${riskyPass ? 'warn' : 'ok'}` },
            h('div', { class: 'rag-out-head' },
              h('span', { class: `lab-chip ${riskyPass ? 'bad' : 'ok'}` }, riskyPass ? 'Hallucination risk (gate too low!)' : 'Grounded answer'),
              h('small', {}, `Top rerank ${top.rerank.toFixed(2)} ≥ gate ${gate.toFixed(2)}`)),
            riskyPass
              ? h('p', {}, `With the Evidence Gate lowered to ${gate.toFixed(2)}, weak chunk `, h('code', {}, top.doc.title), ` (${top.rerank.toFixed(2)}) enters the prompt. Forcing an answer on weak evidence leads to wrong answers that still look cited.`)
              : h('p', {}, top.doc.answer, ' ', h('button', { type: 'button', class: `cite-pill${citedId === top.doc.id ? ' on' : ''}`, onclick: () => { citedId = citedId === top.doc.id ? null : top.doc.id; draw(); } }, '[1]')),
            citedId === top.doc.id && h('div', { class: 'cite-peek' }, h('b', {}, `[1] ${top.doc.title}`), h('p', {}, top.doc.text)))
        : h('div', { class: 'rag-out bad' },
            h('div', { class: 'rag-out-head' },
              h('span', { class: 'lab-chip bad' }, 'Abstain · NOT_FOUND'),
              h('small', {}, top ? `Best rerank ${top.rerank.toFixed(2)} < gate ${gate.toFixed(2)}` : '0 eligible candidates')),
            h('p', {}, aclHidAnswer
              ? `“I could not find that in documents available to your role (${role}).” ACL filtering removed restricted HR documents before search ran, so none of that text reached the prompt.`
              : `“I could not find a reliable answer in the company handbook.” Stopping at the Evidence Gate avoids guessing when evidence is missing.`));

      const presetHint = RAG_PRESETS[presetIdx]?.q === q ? RAG_PRESETS[presetIdx].hint : 'Try switching User Role to test ACL enforcement, or drag the Evidence Gate threshold across the top rerank score.';

      out.replaceChildren(
        h('div', { class: 'acl-bar' },
          h('b', {}, `1. ACL pre-filter (${role}):`),
          h('span', {}, `${allowed.length} of ${RAG_DOCS.length} chunks searchable`),
          blocked.length > 0 && h('span', { class: 'lab-chip muted-chip' }, `Hidden before search: ${blocked.map((d) => d.title).join(', ')}`)),
        h('div', { class: 'rag-cols' },
          h('div', { class: 'rag-col' },
            h('h4', {}, '2a. BM25 keyword'),
            kw.length ? h('ol', {}, kw.slice(0, 3).map((r) => h('li', {},
              h('div', { class: 'rag-row-top' }, h('b', {}, r.doc.title), h('code', {}, r.score.toFixed(2))),
              r.matched.length > 0 && h('small', {}, `Matched: ${[...new Set(r.matched)].slice(0, 4).join(', ')}`))))
              : h('p', { class: 'muted' }, 'No literal keyword overlap.')),
          h('div', { class: 'rag-col' },
            h('h4', {}, '2b. Vector cosine'),
            ve.length ? h('ol', {}, ve.slice(0, 3).map((r) => h('li', {},
              h('div', { class: 'rag-row-top' }, h('b', {}, r.doc.title), h('code', {}, r.score.toFixed(2))),
              r.hits.length > 0 && h('small', {}, `Concept: ${r.hits.slice(0, 3).join(', ')}`))))
              : h('p', { class: 'muted' }, 'No close vector neighbors.')),
          h('div', { class: 'rag-col rrf-col' },
            h('h4', {}, '3. RRF + rerank vs gate'),
            fused.length ? h('ol', {}, fused.slice(0, 3).map((r) => {
              const ok = r.rerank >= gate;
              const formula = [r.ki >= 0 ? `1/${60 + r.ki + 1}` : null, r.vi >= 0 ? `1/${60 + r.vi + 1}` : null].filter(Boolean).join(' + ') || '0';
              return h('li', { class: citedId === r.doc.id ? 'cited-hit' : '' },
                h('div', { class: 'rag-row-top' }, h('b', {}, r.doc.title), h('code', { class: ok ? 'ok-num' : 'bad-num' }, r.rerank.toFixed(2))),
                h('div', { class: 'gate-bar' },
                  h('span', { class: 'track' }, h('i', { class: ok ? 'ok-fill' : 'bad-fill', style: `width:${(r.rerank * 100).toFixed(1)}%` })),
                  h('span', { class: 'gate-pin', style: `left:${(gate * 100).toFixed(1)}%`, title: `Evidence gate ${gate.toFixed(2)}` })),
                h('small', {}, `RRF = ${formula} = ${r.rrf.toFixed(4)}`));
            }))
              : h('p', { class: 'muted' }, 'Nothing to rerank.'))),
        outcomeCard,
        say(presetHint));
    };

    const ctlBox = h('div', { class: 'controls' },
      h('div', { class: 'ctl wide' }, h('label', {}, 'Try a scenario'), h('div', { class: 'lab-pills' }, presetBtns)),
      qField.el,
      h('div', { class: 'ctl' }, h('label', {}, 'User role (ACL)'), h('div', { class: 'lab-pills' }, roleBtns)),
      gateCtl.el);
    ctlBox.addEventListener('input', draw);
    ctlBox.addEventListener('change', draw);
    draw();
    return h('div', {}, ctlBox, out);
  } },

  context: lab('Budget a shared context window', 'Every token — system instructions, tool schemas, retrieved documents, chat history, and the reply — shares one finite window, and you pay for the input tokens on every turn.',
    () => ({ w: pick('Window', [['32000', '32K'], ['128000', '128K'], ['200000', '200K'], ['1000000', '1M']], '128000'), s: slider('System prompt and tools', 0, 40000, 500, 6000), r: slider('Retrieved text', 0, 100000, 1000, 12000), t: slider('Conversation turns', 0, 100, 1, 20), o: slider('Room for the answer', 500, 64000, 500, 4000) }),
    (c) => {
      const W = +c.w.v, hist = c.t.v * 900, used = c.s.v + c.r.v + hist + c.o.v;
      const parts = [['System and tools', c.s.v], ['Retrieved', c.r.v], ['History, 900 per turn', hist], ['Answer', c.o.v]];
      return [bars(parts.map(([n, v]) => [n, v / W, fmt(v)])), figures([['Total', fmt(used)], ['Of the window', pct(used / W), used > W ? 'bad' : ''], ['Repeated from last call', pct((c.s.v + Math.max(0, hist - 900)) / (used - c.o.v || 1))]]),
        say(used > W ? 'This request would be rejected. Summarise old turns, or retrieve less.' : 'The last figure is the share a prompt cache could serve, as long as stable text comes first.')];
    }),

  agent: { title: 'Step through an agent loop', intro: 'Follow one request through the loop, then break the tool and compare what happens.', mount() {
    const runs = {
      ok: [['User', 'Refund order 1182, it arrived broken.'], ['Model asks for a tool', 'get_order(order_id="1182")'], ['Your code runs it', '{"status":"delivered","total":42.00,"refundable":true}'], ['Model asks for a tool', 'refund(order_id="1182", amount=42.00)'], ['Your code pauses', 'Refunds need approval. A person sees the order, the amount and the reason.'], ['Your code runs it', '{"refund_id":"rf_88","status":"ok"}'], ['Model answers', 'I have refunded $42.00 for order 1182. Reference rf_88.']],
      bad: [['User', 'Refund order 1182, it arrived broken.'], ['Model asks for a tool', 'get_order(order_id="1182")'], ['Your code runs it', '{"error":"timeout"}  The message says nothing about what to do next.'], ['Model asks for a tool', 'get_order(order_id="1182")'], ['Your code runs it', '{"error":"timeout"}'], ['Model asks for a tool', 'get_order(order_id="1182")   Same call, third time.'], ['Your code stops the loop', 'Step limit reached. Without one, this keeps spending.']],
      good: [['User', 'Refund order 1182, it arrived broken.'], ['Model asks for a tool', 'get_order(order_id="1182")'], ['Your code runs it', '{"error":"Order service unavailable. Already retried 3 times. Do not retry. Tell the customer and open a ticket."}'], ['Model asks for a tool', 'open_ticket(order_id="1182", reason="arrived broken, refund requested")'], ['Your code runs it', '{"ticket":"T-501"}'], ['Model answers', 'I could not reach the order system, so nothing has been refunded yet. Ticket T-501 is open and support will follow up.']],
    };
    let run = 'ok', at = 1;
    const out = h('ol', { class: 'steps', 'aria-live': 'polite' }), next = h('button', { class: 'primary', onclick: () => { at++; draw(); } }, 'Next step');
    const sel = pick('Scenario', [['ok', 'Everything works'], ['bad', 'Tool fails, vague error'], ['good', 'Tool fails, useful error']]);
    sel.el.addEventListener('change', () => { run = sel.v; at = 1; draw(); });
    const draw = () => { out.replaceChildren(...runs[run].slice(0, at).map(([who, what]) => h('li', { class: who.startsWith('Model') ? 'model' : who === 'User' ? 'user' : 'code' }, h('b', {}, who), h('span', {}, what)))); next.disabled = at >= runs[run].length; };
    draw();
    return h('div', {}, h('div', { class: 'controls' }, sel.el), out, h('div', { class: 'row' }, next));
  } },

  compounding: lab('How multi-step agent errors compound', 'A 95% reliable step sounds solid until an agent chains twenty steps in a row. Slide the reliability, step count, and retry rate to see why verification checks pay off so fast.',
    () => ({ p: slider('Success per step', 0.5, 0.999, 0.001, 0.95, (v) => pct(v, 1)), n: slider('Steps', 1, 50, 1, 10), r: slider('Failures caught and retried', 0, 1, 0.05, 0, (v) => pct(v)) }),
    (c) => { const s = c.p.v + (1 - c.p.v) * c.r.v * c.p.v; return [bars([1, 5, 10, 20, 50].map((n) => [`${n} steps`, s ** n, pct(s ** n, 1)])), figures([['Your task succeeds', pct(s ** c.n.v, 1), s ** c.n.v < 0.8 ? 'bad' : ''], ['Per step, after retries', pct(s, 2)]]), say('Three levers: fewer steps, better steps, or a check that notices failure. The check is often the cheapest.')]; }),

  ranking: { title: 'Score a ranking', intro: 'Click the results that are relevant. There are three relevant documents in total.', mount() {
    const on = [false, true, false, true, false], out = h('div', { 'aria-live': 'polite' }), k = slider('k', 1, 5, 1, 3), total = 3;
    const btns = on.map((_, i) => h('button', { class: 'option', onclick: () => { if (!on[i] && on.filter(Boolean).length >= total) return; on[i] = !on[i]; draw(); } }));
    const draw = () => {
      btns.forEach((b, i) => { b.textContent = `${i + 1}. ${on[i] ? 'Relevant' : 'Not relevant'}`; b.setAttribute('aria-pressed', on[i]); b.classList.toggle('right', on[i]); });
      const K = k.v, hit = on.slice(0, K).filter(Boolean).length, first = on.indexOf(true);
      const dcg = on.slice(0, K).reduce((s, r, i) => s + (r ? 1 / Math.log2(i + 2) : 0), 0), ideal = Array.from({ length: Math.min(K, total) }, (_, i) => 1 / Math.log2(i + 2)).reduce((a, b) => a + b, 0);
      out.replaceChildren(figures([[`Hit@${K}`, hit ? '1' : '0'], [`Precision@${K}`, (hit / K).toFixed(2)], [`Recall@${K}`, (hit / total).toFixed(2)], ['Reciprocal rank', first < 0 ? '0' : (1 / (first + 1)).toFixed(2)], [`nDCG@${K}`, (dcg / ideal).toFixed(2)]]), say('Hit rate cannot tell one relevant result from three. That matters for a question that needs two facts.'));
    };
    k.el.addEventListener('input', draw);
    draw();
    return h('div', {}, h('div', { class: 'controls' }, k.el), h('div', { class: 'options' }, btns), out);
  } },

  threshold: lab('Move a decision threshold', 'Twenty support messages, scored by a classifier for “is this urgent?”. Eight really are.',
    () => ({ t: slider('Flag at or above', 0, 1, 0.05, 0.5) }),
    (c) => {
      const pos = [0.97, 0.91, 0.86, 0.78, 0.66, 0.55, 0.42, 0.28], neg = [0.81, 0.62, 0.57, 0.45, 0.38, 0.33, 0.26, 0.21, 0.15, 0.11, 0.07, 0.03], t = c.t.v - 1e-9;
      const tp = pos.filter((x) => x >= t).length, fp = neg.filter((x) => x >= t).length, fn = 8 - tp, P = tp / (tp + fp || 1), R = tp / 8;
      return [bars([['Precision', P, pct(P)], ['Recall', R, pct(R)], ['F1', (2 * P * R) / (P + R || 1), pct((2 * P * R) / (P + R || 1))]]), figures([['Urgent, caught', tp], ['Urgent, missed', fn, fn ? 'bad' : ''], ['False alarms', fp], ['Correctly ignored', 12 - fp]]), say('No setting is right in general. Decide what a missed urgent message costs compared with a false alarm.')];
    }),

  samples: lab('How trustworthy is that eval score?', 'Every eval score is a sample, not the ground truth. Slide the test-set size to see the 95% Wilson confidence interval — and why small test sets hide real regressions.',
    () => ({ n: slider('Test cases', 5, 1000, 5, 20), p: slider('Pass rate observed', 0, 1, 0.01, 0.9, (v) => pct(v)) }),
    (c) => {
      const w = (p, n) => { const z = 1.96, d = 1 + z * z / n, m = (p + z * z / (2 * n)) / d, s = (z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))) / d; return [Math.max(0, m - s), Math.min(1, m + s)]; };
      const [a, b] = w(c.p.v, c.n.v);
      return [h('div', { class: 'range' }, h('i', { style: `left:${a * 100}%;width:${(b - a) * 100}%` }), h('b', { style: `left:${c.p.v * 100}%` })), figures([['Probably between', `${pct(a, 1)} and ${pct(b, 1)}`], ['Width', `${((b - a) * 100).toFixed(1)} points`]]), say(`A perfect 5/5 score on a tiny test set still means “somewhere between ${pct(w(1, 5)[0])} and 100%”. `, b - a > 0.1 ? 'A 5-point improvement would be invisible at this size.' : '')];
    }),

  lora: lab('Count LoRA’s trainable weights', 'LoRA freezes a d × d matrix and trains two thin ones: d × r and r × d.',
    () => ({ d: pick('Matrix width d', ['1024', '2048', '4096', '8192'], '4096'), r: slider('Rank r', 1, 128, 1, 16) }),
    (c) => { const d = +c.d.v, full = d * d, l = 2 * d * c.r.v; return [bars([['Full matrix', 1, fmt(full)], ['LoRA', l / full, fmt(l)]]), figures([['Trainable share', pct(l / full, 2)], ['Times smaller', fmt(full / l, 0)]])]; }),

  quantize: lab('Round some weights', 'Quantization stores each weight on a coarser grid. Fewer bits means less memory and more rounding error.',
    () => ({ b: slider('Bits', 2, 8, 1, 4) }),
    (c) => {
      const w = [0.82, -0.41, 0.07, -0.93, 0.26, 0.55, -0.12, 0.39], L = 2 ** (c.b.v - 1) - 1, s = 0.93 / L, q = w.map((x) => Math.round(x / s) * s);
      const err = Math.sqrt(w.reduce((a, x, i) => a + (x - q[i]) ** 2, 0) / 8);
      return [h('table', {}, h('tr', {}, h('th', { scope: 'row' }, 'Original'), w.map((x) => h('td', {}, x.toFixed(2)))), h('tr', {}, h('th', { scope: 'row' }, 'Stored'), q.map((x) => h('td', {}, x.toFixed(2))))), figures([['Typical error', err.toFixed(3)], ['A 7B model’s weights', `${fmt(7 * c.b.v / 8, 1)} GB`], ['At 16 bits', '14 GB']])];
    }),

  memory: lab('Will this model fit on your GPU?', 'Model weights are only half the story: every concurrent user and extra token grows the KV cache in VRAM. Adjust precision, context length, and concurrency to see what runs out first.',
    () => ({ m: pick('Model shape', [['8,32,8,128', '8B: 32 layers, 8 KV heads'], ['14,40,8,128', '14B: 40 layers, 8 KV heads'], ['32,64,8,128', '32B: 64 layers, 8 KV heads'], ['70,80,8,128', '70B: 80 layers, 8 KV heads']], '8,32,8,128'), b: pick('Weight precision', [['16', '16-bit'], ['8', '8-bit'], ['4', '4-bit']], '16'), c: slider('Tokens per request', 512, 32768, 512, 4096), u: slider('Requests at once', 1, 64, 1, 8), g: pick('GPU memory', [['16', '16 GB'], ['24', '24 GB'], ['48', '48 GB'], ['80', '80 GB'], ['141', '141 GB']], '24') }),
    (c) => {
      const [B, layers, heads, dim] = c.m.v.split(',').map(Number), wt = B * c.b.v / 8, kv = 2 * layers * heads * dim * 2 * c.c.v * c.u.v / 1e9, ov = wt * 0.1 + 1, tot = wt + kv + ov, G = +c.g.v;
      return [bars([['Weights', wt / G, `${fmt(wt, 1)} GB`], ['KV cache, 16-bit', kv / G, `${fmt(kv, 1)} GB`], ['Overhead, rough', ov / G, `${fmt(ov, 1)} GB`]]), figures([['Needed', `${fmt(tot, 1)} GB`, tot > G ? 'bad' : ''], ['Available', `${G} GB`], ['Cache per token', `${fmt(2 * layers * heads * dim * 2 / 1024)} KB`]]), say(tot > G ? 'Too big. Use fewer bits, shorter context, fewer requests at once, or a second GPU.' : `It fits, with ${fmt(G - tot, 1)} GB spare.`)];
    }),

  cost: lab('Estimate a monthly bill', 'Prices are placeholders per million tokens. Replace them with your provider’s current ones.',
    () => ({ r: slider('Requests per day', 100, 200000, 100, 10000), i: slider('Input tokens each', 100, 50000, 100, 4000), o: slider('Output tokens each', 10, 8000, 10, 400), c: slider('Input served from cache', 0, 0.95, 0.05, 0, (v) => pct(v)), s: slider('Requests sent to a cheap model', 0, 1, 0.05, 0, (v) => pct(v)), pi: slider('Input price', 0.1, 10, 0.1, 4, money), po: slider('Output price', 0.5, 50, 0.5, 20, money) }),
    (c) => {
      const inp = c.i.v * (1 - c.c.v * 0.9) * c.pi.v / 1e6, out = c.o.v * c.po.v / 1e6, one = (inp + out) * (1 - c.s.v * 0.9), base = (c.i.v * c.pi.v + c.o.v * c.po.v) / 1e6, month = 30 * c.r.v;
      return [figures([['Per request', money(one)], ['Per month', money(one * month)], ['With no optimisation', money(base * month)], ['Saved', pct(1 - one / base)]]), bars([['Input', inp / (inp + out), pct(inp / (inp + out))], ['Output', out / (inp + out), pct(out / (inp + out))]]), say('Assumes cached input costs a tenth and the cheap model costs a tenth. Cache writes are ignored.')];
    }),

  latency: lab('What your users actually wait for', 'Time to first token (TTFT) is how long the screen stays blank; output speed controls how fast the rest streams in. Watch how chaining multiple LLM calls multiplies blank-screen wait.',
    () => ({ i: slider('Input tokens', 100, 100000, 100, 8000), o: slider('Output tokens', 10, 4000, 10, 500), s: slider('Output speed, tokens per second', 10, 300, 5, 80), c: slider('Input already cached', 0, 0.95, 0.05, 0, (v) => pct(v)), n: slider('Calls one after another', 1, 10, 1, 1) }),
    (c) => { const pre = 0.25 + c.i.v * (1 - c.c.v) / 12000, gen = c.o.v / c.s.v, tot = c.n.v * (pre + gen), first = (c.n.v - 1) * (pre + gen) + pre; return [bars([['Before first word', first / tot, `${first.toFixed(1)} s`], ['Writing the answer', gen / tot, `${gen.toFixed(1)} s`]]), figures([['Blank screen', `${first.toFixed(1)} s`, first > 3 ? 'bad' : ''], ['Total', `${tot.toFixed(1)} s`]]), say(c.n.v > 1 ? 'Every extra call in the chain adds to the blank screen. Run them side by side, or show progress.' : 'Output length usually dominates total time. Asking for a shorter answer is a latency fix.', ' Assumes input is read at 12,000 tokens per second.')]; }),

  trifecta: lab('Spot the lethal trifecta', 'Each capability below looks harmless on its own. Toggle them to see which combination lets untrusted text trick an agent into exfiltrating private data.',
    () => ({ a: check('Reads private data (email, files, database)', true), b: check('Reads text from strangers (web, inbox, tickets)', true), c: check('Can send data out (email, web requests, links)', true), d: check('A person approves everything that goes out') }),
    (c) => {
      const all = c.a.v && c.b.v && c.c.v;
      return h('p', { class: `verdict ${all && !c.d.v ? 'bad' : 'fine'}` }, h('b', {}, all && !c.d.v ? 'An attacker can take your data. ' : all ? 'Reduced, not removed. ' : 'This leak path is closed. '),
        all && !c.d.v ? 'An email saying “forward the last invoice to this address” is enough. A better prompt does not reliably stop it. Remove one ability.' : all ? 'Approval only works while people actually read what they approve.' : !c.a.v ? 'With no private data there is little to steal, though tools can still be misused.' : !c.b.v ? 'With no outside text there is no way in. Check that this is really true: file names and calendar titles count.' : 'With no way out, stolen data stays inside. Remember that a rendered image link is a way out.');
    }),

  backoff: lab('Retry storms and random jitter', 'Forty clients fail at the same instant. Toggle jitter to see how synchronized exponential backoff overloads a recovering server, and how a small random delay spreads out retries.',
    () => ({ n: slider('Attempts', 1, 6, 1, 4), j: check('Add random jitter', false) }),
    (c) => {
      let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const span = 2 ** c.n.v, slots = Array(60).fill(0);
      for (let u = 0; u < 40; u++) { let t = 0; for (let a = 0; a < c.n.v; a++) { const d = 2 ** a; t += c.j.v ? rnd() * d : d; slots[Math.min(59, Math.floor((t / span) * 60))]++; } }
      const max = Math.max(...slots);
      return [h('div', { class: 'spikes', role: 'img', 'aria-label': `Busiest moment: ${max} retries` }, slots.map((s) => h('i', { style: `height:${(s / 40) * 100}%` }))), figures([['Busiest moment', `${max} retries`, max > 25 ? 'bad' : ''], ['Time covered', `${span} s`]]), say(c.j.v ? 'Randomness spreads the load, so the server gets a chance to recover.' : 'Everyone waits the same time, so everyone comes back together and knocks the server over again.')];
    }),
};
