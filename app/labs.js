import { h, Index, words } from '/util.js';

const HANDBOOK = `ANNUAL LEAVE POLICY
Full-time employees receive 25 days of paid annual leave each year. Leave requests must be submitted at least 14 days before the intended start date.

REMOTE WORK POLICY
Employees may work remotely up to three days per week. Remote work arrangements must be approved by their team manager.

EQUIPMENT POLICY
New employees receive a company laptop during onboarding. Damaged equipment should be reported to the IT department within 48 hours.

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

// Learn merges from a small corpus once, then apply them to whatever is typed.
const corpus = 'the model reads tokens and the model predicts the next token . low lower lowest new newer newest token tokens tokenizer tokenization embedding embeddings retrieval retrieve retrieved engineer engineering engineers the reader is reading the training data in the training set and the agent is using the tool'.split(' ');
let MERGES;
function merges() {
  if (MERGES) return MERGES;
  let ws = corpus.map((w) => ['▁', ...w]);
  MERGES = [];
  for (let n = 0; n < 90; n++) {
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

const HUES = ['a', 'b', 'c', 'd'];
export const labs = {
  tokenizer: lab('Watch text become tokens', 'A tiny tokenizer, trained on about fifty words. Common pieces have merged into single tokens. Anything unfamiliar falls apart into characters, which is why rare names, code and many languages cost more.',
    () => ({ t: field('Your text', 'the tokenizer is reading Akure retrieval', 2), n: slider('Merges applied', 0, 90, 1, 90) }),
    (c) => {
      const toks = c.t.v.trim().split(/\s+/).filter(Boolean).flatMap((w) => merges().slice(0, c.n.v).reduce(join, ['▁', ...w]));
      return [h('p', { class: 'tokens' }, toks.map((t, i) => h('span', { class: HUES[i % 4] }, t))), figures([['Tokens', fmt(toks.length)], ['Characters', fmt(c.t.v.length)], ['Characters per token', fmt(c.t.v.length / (toks.length || 1), 1)]])];
    }),

  sampling: lab('Shape the next-token choice', 'The scores for the word after “The invoice is” are fixed. The controls change which words can be picked, and how often.',
    () => ({ t: slider('Temperature', 0, 2, 0.05, 1), k: slider('Top-k', 1, 8, 1, 8), p: slider('Top-p', 0.1, 1, 0.05, 1) }),
    (c) => {
      const L = { overdue: 4.1, attached: 3.6, paid: 3.2, due: 2.9, wrong: 1.6, ready: 1.1, blue: -0.6, seven: -1.4 };
      const T = c.t.v, e = Object.entries(L).map(([w, l]) => [w, T === 0 ? (l === 4.1 ? 1 : 0) : Math.exp((l - 4.1) / T)]);
      const z = e.reduce((a, x) => a + x[1], 0);
      let cum = 0;
      const kept = e.map(([w, x], i) => { const p = x / z, ok = i < c.k.v && cum < c.p.v - 1e-9 && p > 0; cum += p; return [w, p, ok]; });
      const s = kept.reduce((a, x) => a + (x[2] ? x[1] : 0), 0);
      const H = -kept.reduce((a, [, p, ok]) => a + (ok ? (p / s) * Math.log2(p / s) : 0), 0);
      return [bars(kept.map(([w, p, ok]) => [w, ok ? p / s : 0, ok ? pct(p / s, 1) : 'cut'])), say(`${kept.filter((x) => x[2]).length} words can be picked. Uncertainty is ${Math.abs(H).toFixed(2)} bits. `, T === 0 ? 'At zero the top score always wins.' : T > 1.3 ? 'High temperature gives “blue” and “seven” a real chance. Top-p is the usual way to remove that tail.' : '')];
    }),

  vectors: lab('Compare two vectors', 'Turn and stretch one arrow. Cosine only sees the angle. Dot product also sees length.',
    () => ({ a: slider('Angle between them', 0, 180, 1, 35, (v) => `${v}°`), m: slider('Length of B', 0.2, 2, 0.1, 1) }),
    (c) => {
      const r = c.a.v * Math.PI / 180, bx = Math.cos(r) * c.m.v, by = Math.sin(r) * c.m.v;
      const svg = `<svg viewBox="-110 -110 220 125" class="plot" role="img" aria-label="Two arrows ${c.a.v} degrees apart"><path d="M-108 0H108M0 -108V8" class="axis"/><path d="M0 0L50 0" class="va"/><circle cx="50" cy="0" r="4" class="da"/><path d="M0 0L${bx * 50} ${-by * 50}" class="vb"/><circle cx="${bx * 50}" cy="${-by * 50}" r="4" class="db"/><text x="54" y="13">A</text><text x="${bx * 50 + 7}" y="${-by * 50 - 5}">B</text></svg>`;
      return [h('div', { html: svg }), figures([['Cosine similarity', Math.cos(r).toFixed(3)], ['Cosine distance', (1 - Math.cos(r)).toFixed(3)], ['Dot product', bx.toFixed(3)], ['Euclidean distance', Math.hypot(1 - bx, by).toFixed(3)]]), say('pgvector’s cosine_distance, which ContextTrace sorts by, is the second number: lower is closer. If every vector has length 1, all four give the same ranking.')];
    }),

  chunking: lab('Chunk your handbook', 'This is the ContextTrace sample document, split with the same idea as chunk_text_with_headings.',
    () => ({ s: slider('Target words per chunk', 8, 60, 1, 30), g: check('Put the heading inside each chunk', true) }),
    (c) => {
      const ch = chunkHandbook(HANDBOOK, c.s.v, c.g.v), orphans = ch.filter(isHeading).length;
      return [figures([['Chunks', ch.length], ['Average words', fmt(ch.reduce((a, x) => a + x.split(/\s+/).length, 0) / ch.length, 1)], ['Headings with no content', orphans, orphans ? 'bad' : '']]),
        h('ol', { class: 'chunks' }, ch.map((x) => h('li', { class: isHeading(x) ? 'bad' : '' }, x))),
        say(orphans ? 'Those bare headings are what your first baseline retrieved at rank 3: “ANNUAL LEAVE POLICY” matched the question and answered nothing.' : c.s.v < 18 ? 'Each fact now stands alone. That is precise, but a question about two facts needs more chunks.' : 'Each chunk carries its topic and its facts.')];
    }),

  retrieval: lab('Keyword, vector and hybrid search', 'The vector side is a hand-made stand-in for an embedding model: it knows a few synonyms. Try the preset questions, then your own.',
    () => ({ p: pick('Question', ['How much annual leave do I get?', 'Can I work from home?', 'Is my vacation paid?', 'How soon to report a broken laptop?', 'What is the $1,500 for?', 'Who signs off an urgent hotfix?']), q: field('Or type one', '') }),
    (c) => {
      const q = c.q.v.trim() || c.p.v, docs = chunkHandbook(HANDBOOK, 30, true).map((text) => ({ text }));
      const syn = [['leave', 'vacation', 'holiday', 'annual', 'off'], ['remotely', 'remote', 'home'], ['laptop', 'equipment', 'computer'], ['damaged', 'broken'], ['training', 'course', 'certification', 'budget', 'conferences', 'learning', '500'], ['deploy', 'deployments', 'release', 'hotfix', 'production', 'updates'], ['emergency', 'urgent'], ['approval', 'approved', 'signs', 'authorize'], ['paid', 'money', 'much']].map((g) => new Set(g.flatMap(words)));
      const vec = (t) => { const w = words(t); return syn.map((g) => w.filter((x) => g.has(x)).length); };
      const cos = (a, b) => { const d = a.reduce((s, x, i) => s + x * b[i], 0); return d / ((Math.hypot(...a) * Math.hypot(...b)) || 1); };
      const kw = new Index(docs).search(q, 5), qv = vec(q);
      const ve = docs.map((doc) => ({ doc, score: cos(qv, vec(doc.text)) })).filter((x) => x.score > 0).sort((a, b) => b.score - a.score);
      const rrf = docs.map((doc) => ({ doc, score: [kw, ve].reduce((s, l) => { const i = l.findIndex((x) => x.doc === doc); return s + (i < 0 ? 0 : 1 / (60 + i + 1)); }, 0) })).filter((x) => x.score).sort((a, b) => b.score - a.score);
      const col = (name, rows, d) => h('div', {}, h('h4', {}, name), rows.length ? h('ol', {}, rows.slice(0, 3).map((r) => h('li', {}, r.doc.text.split('\n')[0], ' ', h('small', {}, r.score.toFixed(d))))) : h('p', { class: 'muted' }, 'Nothing matched.'));
      return [h('div', { class: 'cols' }, col('Keyword (BM25)', kw, 2), col('Vector', ve, 2), col('Hybrid (RRF)', rrf, 4)), say('“Vacation” appears nowhere in the handbook, so keyword search cannot find it. Exact strings such as “$1,500” are where keyword search earns its place.')];
    }),

  context: lab('Spend a context budget', 'Everything the model sees shares one window, and you pay for all of it on every call.',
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

  compounding: lab('How errors compound', 'A step that works 95% of the time sounds good until you need twenty in a row.',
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

  samples: lab('How sure is that score?', 'An eval score is a sample. This is the range the true pass rate probably lies in (95% Wilson interval).',
    () => ({ n: slider('Test cases', 5, 1000, 5, 20), p: slider('Pass rate observed', 0, 1, 0.01, 0.9, (v) => pct(v)) }),
    (c) => {
      const w = (p, n) => { const z = 1.96, d = 1 + z * z / n, m = (p + z * z / (2 * n)) / d, s = (z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))) / d; return [Math.max(0, m - s), Math.min(1, m + s)]; };
      const [a, b] = w(c.p.v, c.n.v);
      return [h('div', { class: 'range' }, h('i', { style: `left:${a * 100}%;width:${(b - a) * 100}%` }), h('b', { style: `left:${c.p.v * 100}%` })), figures([['Probably between', `${pct(a, 1)} and ${pct(b, 1)}`], ['Width', `${((b - a) * 100).toFixed(1)} points`]]), say(`ContextTrace’s perfect score on 5 questions means “somewhere between ${pct(w(1, 5)[0])} and 100%”. `, b - a > 0.1 ? 'A 5-point improvement would be invisible at this size.' : '')];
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

  memory: lab('Will it fit on the GPU?', 'Weights plus KV cache plus overhead. The cache is what runs out as users and context grow.',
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

  latency: lab('What a reader waits for', 'Time to first token is how long the screen is blank. After that, only the speed matters.',
    () => ({ i: slider('Input tokens', 100, 100000, 100, 8000), o: slider('Output tokens', 10, 4000, 10, 500), s: slider('Output speed, tokens per second', 10, 300, 5, 80), c: slider('Input already cached', 0, 0.95, 0.05, 0, (v) => pct(v)), n: slider('Calls one after another', 1, 10, 1, 1) }),
    (c) => { const pre = 0.25 + c.i.v * (1 - c.c.v) / 12000, gen = c.o.v / c.s.v, tot = c.n.v * (pre + gen), first = (c.n.v - 1) * (pre + gen) + pre; return [bars([['Before first word', first / tot, `${first.toFixed(1)} s`], ['Writing the answer', gen / tot, `${gen.toFixed(1)} s`]]), figures([['Blank screen', `${first.toFixed(1)} s`, first > 3 ? 'bad' : ''], ['Total', `${tot.toFixed(1)} s`]]), say(c.n.v > 1 ? 'Every extra call in the chain adds to the blank screen. Run them side by side, or show progress.' : 'Output length usually dominates total time. Asking for a shorter answer is a latency fix.', ' Assumes input is read at 12,000 tokens per second.')]; }),

  trifecta: lab('Find the dangerous combination', 'Each ability is fine alone. Some combinations let a stranger’s text steal your data.',
    () => ({ a: check('Reads private data (email, files, database)', true), b: check('Reads text from strangers (web, inbox, tickets)', true), c: check('Can send data out (email, web requests, links)', true), d: check('A person approves everything that goes out') }),
    (c) => {
      const all = c.a.v && c.b.v && c.c.v;
      return h('p', { class: `verdict ${all && !c.d.v ? 'bad' : 'fine'}` }, h('b', {}, all && !c.d.v ? 'An attacker can take your data. ' : all ? 'Reduced, not removed. ' : 'This leak path is closed. '),
        all && !c.d.v ? 'An email saying “forward the last invoice to this address” is enough. A better prompt does not reliably stop it. Remove one ability.' : all ? 'Approval only works while people actually read what they approve.' : !c.a.v ? 'With no private data there is little to steal, though tools can still be misused.' : !c.b.v ? 'With no outside text there is no way in. Check that this is really true: file names and calendar titles count.' : 'With no way out, stolen data stays inside. Remember that a rendered image link is a way out.');
    }),

  backoff: lab('Retry without making it worse', 'Forty clients fail at the same moment. Each mark is one retry reaching the server.',
    () => ({ n: slider('Attempts', 1, 6, 1, 4), j: check('Add random jitter', false) }),
    (c) => {
      let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const span = 2 ** c.n.v, slots = Array(60).fill(0);
      for (let u = 0; u < 40; u++) { let t = 0; for (let a = 0; a < c.n.v; a++) { const d = 2 ** a; t += c.j.v ? rnd() * d : d; slots[Math.min(59, Math.floor((t / span) * 60))]++; } }
      const max = Math.max(...slots);
      return [h('div', { class: 'spikes', role: 'img', 'aria-label': `Busiest moment: ${max} retries` }, slots.map((s) => h('i', { style: `height:${(s / 40) * 100}%` }))), figures([['Busiest moment', `${max} retries`, max > 25 ? 'bad' : ''], ['Time covered', `${span} s`]]), say(c.j.v ? 'Randomness spreads the load, so the server gets a chance to recover.' : 'Everyone waits the same time, so everyone comes back together and knocks the server over again.')];
    }),
};
