// Answers that are small interfaces. A tutor, or the book itself, describes them one component per line of JSON.
// Nothing in here can run code from a model: sums are read by a small calculator, and all text is escaped.
import { h } from '/util.js';
import { safe, snippet } from '/render.js';
import { picture, checkPicture } from '/pictures.js';
import { explainer, plot } from '/explain.js';

// ---------- the calculator: numbers, names, + - * / % ^, comparisons, a ? b : c, and a few functions ----------
const FN = { min: Math.min, max: Math.max, round: (x, d = 0) => Math.round(x * 10 ** d) / 10 ** d, sqrt: Math.sqrt, exp: Math.exp, log: Math.log, abs: Math.abs, floor: Math.floor, ceil: Math.ceil, pow: Math.pow };
export function formula(src) {
  const t = String(src).match(/\d+\.?\d*(?:e[+-]?\d+)?|\.\d+|[a-zA-Z_]\w*|<=|>=|==|!=|[-+*/%^()<>?:,]|\S/g) || []; let i = 0;
  const eat = (x) => (t[i] === x ? (i++, true) : false), need = (x) => { if (!eat(x)) throw new Error(`expected ${x}`); };
  const left = (next, ops) => () => { let a = next(); while (ops[t[i]] && i < t.length) { const f = ops[t[i++]], l = a, r = next(); a = (v) => f(l(v), r(v)); } return a; };
  const atom = () => {
    if (eat('(')) { const e = tern(); need(')'); return e; }
    if (eat('+')) return power();
    if (eat('-')) { const e = power(); return (v) => -e(v); }
    const x = t[i++]; if (x == null) throw new Error('unfinished');
    if (/^[\d.]/.test(x)) { const n = Number(x); return () => n; }
    if (!/^[a-zA-Z_]/.test(x)) throw new Error(`unexpected ${x}`);
    if (eat('(')) { if (!Object.hasOwn(FN, x)) throw new Error(`no function ${x}`); const a = []; if (!eat(')')) { do a.push(tern()); while (eat(',')); need(')'); } return (v) => FN[x](...a.map((f) => f(v))); }
    return (v) => { if (!Object.hasOwn(v, x)) throw new Error(`no value ${x}`); return Number(v[x]); };
  };
  const power = () => { const a = atom(); if (eat('^')) { const b = power(); return (v) => a(v) ** b(v); } return a; };
  const mul = left(power, { '*': (a, b) => a * b, '/': (a, b) => a / b, '%': (a, b) => a % b }), add = left(mul, { '+': (a, b) => a + b, '-': (a, b) => a - b });
  const cmp = left(add, { '<': (a, b) => +(a < b), '>': (a, b) => +(a > b), '<=': (a, b) => +(a <= b), '>=': (a, b) => +(a >= b), '==': (a, b) => +(a === b), '!=': (a, b) => +(a !== b) });
  function tern() { const c = cmp(); if (!eat('?')) return c; const a = tern(); need(':'); const b = tern(); return (v) => (c(v) ? a(v) : b(v)); }
  const f = tern(); if (i < t.length) throw new Error(`unexpected ${t[i]}`); return f;
}
const show = (x) => (typeof x !== 'number' ? String(x) : !Number.isFinite(x) ? '–' : Math.abs(x) >= 1000 ? Math.round(x).toLocaleString('en') : String(Math.round(x * 100) / 100));

// ---------- the components ----------
export const KINDS = ['text', 'compare', 'steps', 'flow', 'slider', 'choice', 'figures', 'bars', 'line', 'table', 'quiz', 'code', 'picture', 'term', 'next', 'action'];
export function makeUI(ctx, state = Object.create(null)) {
  const live = [], rich = (s) => ctx.link(safe(String(s ?? '')));
  const line = (s) => rich(s).replace(/^<p>|<\/p>\s*$/g, '');
  const val = (x) => (typeof x === 'string' && x.startsWith('=') ? formula(x.slice(1))(state) : x);
  const fill = (s) => String(s ?? '').replace(/\{([^{}]+)\}/g, (_, e) => { try { return show(formula(e)(state)); } catch { return `{${e}}`; } });
  const refresh = () => live.forEach((f) => f());
  const reactive = (el, draw) => { const f = () => { try { el.replaceChildren(...[draw()].flat().filter(Boolean)); } catch (e) { el.replaceChildren(h('p', { class: 'muted' }, `This part could not be worked out (${e.message}).`)); } }; live.push(f); f(); return el; };
  const arr = (x) => { if (!Array.isArray(x)) throw new Error('a list is missing'); return x; };
  const make = {
    text: (c) => reactive(h('div', { class: 'u-text' }), () => h('div', { html: rich(fill(c.text)) })),
    compare: (c) => h('div', { class: 'u-compare' }, arr(c.items).map((x) => h('section', { class: x.name === c.pick ? 'pick' : '' }, h('h4', {}, x.name), x.name === c.pick && h('small', { class: 'ok' }, 'Better fit here'), h('ul', {}, arr(x.points).map((p) => h('li', { html: line(p) })))))),
    steps: (c) => { let at = 0; const body = h('div', { class: 'u-step', 'aria-live': 'polite' }), ss = arr(c.steps); const draw = () => { body.replaceChildren(h('h4', {}, `${at + 1}. ${ss[at].title}`), h('div', { html: rich(ss[at].text) })); back.disabled = !at; next.disabled = at === ss.length - 1; dots.replaceChildren(...ss.map((s, i) => h('button', { class: i === at ? 'on' : i < at ? 'been' : '', 'aria-label': `Step ${i + 1}: ${s.title}`, onclick: () => { at = i; draw(); } }))); }; const dots = h('div', { class: 'dots' }), back = h('button', { class: 'quiet', onclick: () => { at--; draw(); } }, 'Back'), next = h('button', { class: 'primary', onclick: () => { at++; draw(); } }, 'Next'); draw(); return h('div', { class: 'u-steps' }, dots, body, h('div', { class: 'row' }, back, next)); },
    flow: (c) => {
      const p = { slug: 'x', title: String(c.title || 'How it flows'), claim: String(c.claim || ''), nodes: arr(c.parts).map((n) => ({ id: String(n.id), kind: n.draw, c: Number(n.col), r: Number(n.row), label: String(n.label), about: String(n.about || '') })), links: arr(c.links).map(([a, b]) => [String(a), String(b)]), runs: (c.runs || [{ name: 'Flow', steps: c.steps }]).map((r) => ({ name: String(r.name), steps: arr(r.steps).map((s) => ({ a: String(s.from), b: s.to && String(s.to), bad: Boolean(s.fails), data: s.carries && String(s.carries), say: String(s.say) })) })) };
      if (p.nodes.some((n) => !/^\w+$/.test(n.id) || !(n.c >= 0 && n.c < 6 && n.r >= 0 && n.r < 5))) throw new Error('a part is misplaced');
      p.claim ||= p.title; const bad = checkPicture(p); if (bad.length) throw new Error(bad[0]); return picture(p, { rich: line, compact: true });
    },
    slider: (c) => { if (!/^[a-zA-Z_]\w*$/.test(c.name)) throw new Error('a slider needs a name'); state[c.name] ??= Number(c.value); const o = h('output', {}, show(state[c.name])); return h('div', { class: 'ctl' }, h('label', {}, h('span', {}, c.label), o), h('input', { type: 'range', 'aria-label': c.label, min: String(c.min), max: String(c.max), step: String(c.step || 1), value: String(state[c.name]), oninput: (e) => { state[c.name] = Number(e.target.value); o.textContent = show(state[c.name]); refresh(); } })); },
    choice: (c) => { if (!/^[a-zA-Z_]\w*$/.test(c.name)) throw new Error('a choice needs a name'); const os = arr(c.options); state[c.name] ??= Number(os[0].value); const id = `u${Math.random()}`; return h('fieldset', { class: 'ctl seg' }, h('legend', {}, c.label), h('div', {}, os.map((x) => h('label', {}, h('input', { type: 'radio', name: id, checked: Number(x.value) === state[c.name], onchange: () => { state[c.name] = Number(x.value); refresh(); } }), h('span', {}, x.label))))); },
    figures: (c) => reactive(h('div'), () => h('dl', { class: 'figures' }, arr(c.rows).map(([k, v, unit]) => h('div', {}, h('dt', {}, k), h('dd', {}, `${show(val(v))}${unit ? ` ${unit}` : ''}`))))),
    bars: (c) => reactive(h('div'), () => { const rows = arr(c.rows).map(([k, v]) => [k, Number(val(v))]), top = Number(c.top) || Math.max(...rows.map(([, v]) => v), 1e-9); return [c.title && h('p', { class: 'cap' }, c.title), h('div', { class: 'bars' }, rows.flatMap(([k, v]) => [h('span', { class: 'name' }, k), h('span', { class: 'track' }, h('i', { style: `width:${Math.max(0, Math.min(100, (v / top) * 100))}%` })), h('span', { class: 'val' }, `${show(v)}${c.unit ? ` ${c.unit}` : ''}`)]))]; }),
    line: (c) => reactive(h('div'), () => { const n = 40, a = Number(c.from), b = Number(c.to), fs = arr(c.lines).slice(0, 4).map(([name, f]) => ({ name, f: formula(String(f).replace(/^=/, '')) })); const ls = fs.map(({ name, f }) => ({ name, ys: Array.from({ length: n + 1 }, (_, i) => f({ ...state, [c.x]: a + ((b - a) * i) / n })) })); return [c.title && h('p', { class: 'cap' }, c.title), plot({ lines: ls, x: c.label || c.x, y: `${c.label || c.x} from ${show(a)} to ${show(b)}`, low: Math.min(0, ...ls.flatMap((l) => l.ys)), label: c.title || 'Chart', fmt: show })]; }),
    table: (c) => h('div', { class: 'scroll', tabindex: '0' }, h('table', {}, h('thead', {}, h('tr', {}, arr(c.head).map((x) => h('th', {}, x)))), h('tbody', {}, arr(c.rows).map((r) => h('tr', {}, r.map((x) => h('td', { html: line(x) }))))))),
    quiz: (c) => { const os = arr(c.options), reply = h('p', { class: 'reply', role: 'status' }); if (os.filter((o) => o.right).length !== 1) throw new Error('a question needs one right answer'); const bs = os.map((o) => h('button', { class: 'option', html: line(o.text), onclick: () => { bs.forEach((b, i) => { b.classList.toggle('right', os[i] === o && Boolean(o.right)); b.classList.toggle('wrong', os[i] === o && !o.right); }); reply.innerHTML = `<b>${o.right ? 'Right.' : 'Not quite.'}</b> ${line(o.why)}`; } })); return h('div', { class: 'choices' }, h('p', { class: 'ask', html: line(c.q) }), h('div', { class: 'options' }, bs), reply); },
    code: (c) => snippet(String(c.code), 'python', c.title || 'Try it', true, 'tutor'),
    picture: (c) => { const el = ctx.draw(c.name, true); if (!el) throw new Error(`no picture ${c.name}`); return el; },
    term: (c) => { const el = ctx.term(c.slug); if (!el) throw new Error(`no term ${c.slug}`); return el; },
    links: (c) => h('ul', { class: 'u-links' }, arr(c.items).map((x) => h('li', {}, h('a', { href: `#/${x.kind}/${x.slug}` }, x.title), h('p', {}, x.text)))),
    next: (c) => h('div', { class: 'u-next' }, arr(c.questions).map((q) => h('button', { class: 'chipq', onclick: () => ctx.ask(String(q)) }, q))),
    action: (c) => (ctx.actions?.[c.do] ? h('button', { class: 'primary', onclick: ctx.actions[c.do] }, c.label) : null),
  };
  const add = (c) => {
    try { if (!c || !Object.hasOwn(make, c.is)) throw new Error('unknown part'); return make[c.is](c); } catch (e) { return h('p', { class: 'muted' }, `A part of this answer could not be drawn: ${e.message}.`); }
  };
  return { add, state };
}
const controls = new Set(['slider', 'choice']);
// Puts neighbouring controls together, everything else below one another.
export function place(host, el, c) { if (!el) return; if (controls.has(c.is)) { let g = host.lastElementChild; if (!g?.classList.contains('controls')) { g = h('div', { class: 'controls' }); host.append(g); } g.append(el); } else host.append(el); }
export function renderUI(parts, ctx) { const ui = makeUI(ctx), host = h('div', { class: 'u' }); parts.forEach((c) => place(host, ui.add(c), c)); return host; }

// A reply while it is still being written: text and interfaces appear piece by piece, and what you have set stays set.
export function liveReply(ctx) {
  const el = h('div', { class: 'u' }), segs = [];
  return { el, update(text, done) {
    const parts = []; let rest = text;
    for (;;) { const m = rest.match(/(^|\n)```ui[^\n]*\n/); if (!m) { if (!done) rest = rest.replace(/(^|\n)`{1,3}(u|ui)?$/, '$1'); parts.push(['md', rest, true]); break; } parts.push(['md', rest.slice(0, m.index), true]); rest = rest.slice(m.index + m[0].length); const e = rest.search(/(^|\n)```\s*(\n|$)/); if (e < 0) { parts.push(['ui', rest, done]); break; } parts.push(['ui', rest.slice(0, e), true]); rest = rest.slice(e).replace(/^\n?```\s*/, ''); }
    parts.forEach(([kind, t, whole], i) => {
      let s = segs[i]; if (!s) { s = segs[i] = { kind, el: h('div', { class: kind === 'ui' ? 'u' : 'u-text' }), n: 0, last: null }; if (kind === 'ui') { s.ui = makeUI(ctx); s.wait = h('p', { class: 'building' }, 'Drawing…'); s.box = h('div', { class: 'u' }); s.el.append(s.box, s.wait); } el.append(s.el); }
      if (kind === 'md') { if (t !== s.last) { s.last = t; s.el.innerHTML = ctx.link(safe(t)); } return; }
      const lines = t.split('\n'), ready = whole ? lines : lines.slice(0, -1);
      for (; s.n < ready.length; s.n++) { const l = ready[s.n].trim(); if (!l) continue; let c; try { c = JSON.parse(l); } catch { s.box.append(h('p', { class: 'muted' }, 'A part of this answer arrived damaged.')); continue; } place(s.box, s.ui.add(c), c); }
      s.wait.hidden = whole;
    });
  } };
}

export const UI_GUIDE = `You can answer with small live interfaces as well as text. Choose the form that fits the question, and stay with plain text when that is the clearest answer.
- "What is the difference between A and B": compare. "How does it work": flow, steps or picture. "What happens if, how much": slider or choice with figures, bars or line. "Test me": quiz.
Write an interface as a fenced block that starts with \`\`\`ui and holds ONE JSON object per line, nothing else. The lines appear one by one while you write, so put the most useful first. Keep normal explanation outside the block and short. Use at most two blocks.
Components:
{"is":"text","text":"markdown, may contain {formula}"}
{"is":"compare","items":[{"name":"A","points":["…"]},{"name":"B","points":["…"]}],"pick":"A"}   pick is optional
{"is":"steps","steps":[{"title":"…","text":"…"}]}
{"is":"flow","title":"…","claim":"one sentence","parts":[{"id":"app","draw":"server","col":0,"row":0,"label":"Your program","about":"…"}],"links":[["app","db"]],"steps":[{"from":"app","to":"db","carries":"the data","say":"what happens","fails":false}]}   every step needs a link between its two parts; columns 0-4, rows 0-3, one part per place. For several situations use "runs":[{"name":"…","steps":[…]}] instead of steps.
{"is":"slider","name":"users","label":"Users","min":1,"max":100,"step":1,"value":10}
{"is":"choice","name":"price","label":"Model","options":[{"value":3,"label":"Small"},{"value":15,"label":"Large"}]}
{"is":"figures","rows":[["Cost per day","=users*price/100","€"]]}
{"is":"bars","title":"…","unit":"ms","rows":[["Search","=40+users"],["Model",900]]}
{"is":"line","title":"…","x":"n","label":"Messages","from":0,"to":50,"lines":[["Tokens sent","n*n*users"]]}
{"is":"table","head":["…"],"rows":[["…"]]}
{"is":"quiz","q":"…","options":[{"text":"…","right":true,"why":"…"},{"text":"…","why":"…"}]}
{"is":"code","title":"…","code":"python that prints something"}
{"is":"picture","name":"…"}   a drawing the book already has
{"is":"next","questions":["…"]}   up to three good follow-up questions
Formulas know + - * / % ^ ( ) < > <= >= == != a?b:c, min max round sqrt exp log abs floor ceil pow, and the names of the sliders and choices in the same block.
Things you can draw in a flow: DRAWINGS
Pictures the book has: PICTURES`;
