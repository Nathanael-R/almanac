// Watch your own code run: every line it takes, what each name holds, and what the line means.
import { h, esc } from '/util.js';
import { highlight, mdInline, snippet } from '/render.js';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function value(s, old) {
  if (!s) return '';
  if (s.k === 'v') return h('code', { class: 'val' }, s.t);
  if (s.k === 'list') return s.n ? h('span', { class: 'cells' }, s.i.map((x, i) => h('span', { class: old?.k === 'list' && old.i[i] !== x ? 'new' : '' }, h('small', {}, i), h('code', {}, x))), s.n > s.i.length && h('span', { class: 'more' }, `and ${s.n - s.i.length} more`)) : h('span', { class: 'muted' }, 'empty');
  const was = new Map(old?.k === 'dict' ? old.i : []);
  return s.n ? h('span', { class: 'pairs' }, s.i.map(([k, v]) => h('span', { class: old && was.get(k) !== v ? 'new' : '' }, h('code', {}, k), h('code', {}, v))), s.n > s.i.length && h('span', { class: 'more' }, `and ${s.n - s.i.length} more`)) : h('span', { class: 'muted' }, 'empty');
}
const NAMES = { int: 'whole number', float: 'number', str: 'text', bool: 'true or false', NoneType: 'nothing', dict: 'dictionary', tuple: 'fixed list', error: 'error' };

export function watcher({ file, checks, helpers, code, ask, onClose }) {
  let data, at = 0, timer = null, picked = null, turn = 0;
  const box = h('section', { class: 'watch', 'aria-label': 'Watch it run' });
  const stopPlay = () => { clearInterval(timer); timer = null; if (box.play) box.play.textContent = 'Play'; };
  async function load(which = null) {
    stopPlay();
    const mine = ++turn, source = code();
    if (!box.children.length) box.replaceChildren(h('p', { class: 'muted pad' }, 'Running it slowly…'));
    let got = null;
    const payload = JSON.stringify([file, source, helpers || '', checks.map((c) => c.expr), which]);
    const r = await ask(`import json, watch\nprint("__FB_WATCH__" + watch.report(*json.loads(${JSON.stringify(payload)})))`, (t) => { if (t.startsWith('__FB_WATCH__')) { try { got = JSON.parse(t.slice(12)); } catch { /* ignore non-JSON */ } } });
    if (mine !== turn) return;
    if (!got) { box.replaceChildren(h('p', { class: 'pad' }, r?.text?.split('\n').pop() || 'It could not be replayed.'), h('div', { class: 'row pad' }, h('button', { class: 'quiet', onclick: onClose }, 'Close'))); return; }
    data = { ...got, source: source.split('\n') }; picked = got.which; at = 0;
    draw();
  }
  function draw() {
    const { steps, words, source } = data;
    let looking = steps[0]?.l || data.at || Number(Object.keys(words)[0]) || 1;
    const rows = source.map((l, i) => h('button', { class: 'cl', onclick: () => { stopPlay(); const j = steps.findIndex((s, k) => k >= at && s.l === i + 1), k = j < 0 ? steps.findIndex((s) => s.l === i + 1) : j; if (k >= 0) go(k); else { looking = i + 1; words_(); } } }, h('small', {}, i + 1), h('code', { html: highlight(l, 'python') || ' ' })));
    const list = h('div', { class: 'cls' }, rows), vars = h('div', { class: 'vars', 'aria-live': 'polite' }), say = h('div', { class: 'plain', 'aria-live': 'polite' }), count = h('span', { class: 'muted count' }), now = h('p', { class: 'nowline', 'aria-live': 'polite' });
    const range = h('input', { type: 'range', min: '0', max: String(Math.max(0, steps.length - 1)), value: '0', 'aria-label': 'Step', oninput: () => { stopPlay(); go(Number(range.value)); } });
    const words_ = () => {
      rows.forEach((r, i) => r.classList.toggle('look', i + 1 === looking));
      const w = words[looking];
      now.replaceChildren(h('b', {}, `Line ${looking}`), w?.say ? h('span', { html: mdInline(w.say) }) : h('span', { class: 'muted' }, 'Blank line or continuation of the line above.'));
      say.replaceChildren(...[w?.parts?.length > 0 && h('h4', {}, 'Python syntax on this line'),
        ...(w?.parts || []).map(([t, text, ex]) => { const d = h('details', {}, h('summary', {}, h('code', {}, t), h('span', { html: mdInline(text) }))); d.addEventListener('toggle', () => { if (d.open && !d.dataset.full) { d.dataset.full = 1; d.append(snippet(ex.replace(/^(?! |if |for |print)(.+?) {2,}# (.*)$/gm, 'print($1)  # $2'), 'python', '', true, 'words')); } }); return d; })].filter(Boolean));
    };
    function go(i) {
      at = Math.max(0, Math.min(steps.length - 1, i));
      const s = steps[at]; if (!s) { words_(); return; }
      let prev = null; for (let k = at - 1; k >= 0 && !prev; k--) if (steps[k].f === s.f && steps[k].d === s.d) prev = steps[k];
      const old = new Map(prev?.v || []);
      range.value = at; count.textContent = `${at + 1} of ${steps.length}${data.full ? '+' : ''}`;
      rows.forEach((r, k) => { r.classList.toggle('now', k + 1 === s.l); r.classList.toggle('broke', k + 1 === s.l && s.e === 'error'); });
      const row = rows[s.l - 1]; if (row) { const t = row.offsetTop - list.offsetTop; if (t < list.scrollTop || t > list.scrollTop + list.clientHeight - 30) list.scrollTop = t - list.clientHeight / 2; }
      looking = s.l; words_();
      const end = at === steps.length - 1 && !data.full;
      vars.replaceChildren(...[h('h4', {}, h('code', {}, s.f), s.d > 1 && h('small', {}, ` ${s.d} calls deep`)),
        s.v.length ? h('dl', {}, s.v.map(([n, v]) => { const o = old.get(n), fresh = prev ? !same(o, v) : false; return h('div', { class: fresh ? 'changed' : '' }, h('dt', {}, h('b', {}, n), h('small', {}, `${NAMES[v.y] || v.y}${v.n != null ? `, ${v.n} items` : ''}`)), h('dd', {}, value(v, o))); })) : h('p', { class: 'muted' }, 'No local variables set yet.'),
        s.e === 'back' && h('p', { class: 'gives' }, 'Returns ', value(s.r)), s.e === 'error' && h('p', { class: 'verdict bad' }, s.r),
        end && h('p', { class: `verdict ${data.result.v.t === 'True' ? 'fine' : 'bad'}` }, data.result.v.t === 'True' ? 'This check passes.' : data.result.ok ? 'This check did not pass yet. Step back a few lines to see where the values diverged from what you expected.' : `Stopped with an error: ${data.result.v.t}`)].filter(Boolean));
    }
    const step = (d) => { stopPlay(); go(at + d); };
    box.play = h('button', { class: 'primary', onclick: () => { if (timer) return stopPlay(); if (at >= steps.length - 1) go(0); box.play.textContent = 'Pause'; timer = setInterval(() => { if (!box.isConnected || at >= steps.length - 1) return stopPlay(); go(at + 1); }, 750); } }, 'Play');
    box.replaceChildren(...[h('div', { class: 'watch-top' }, h('label', {}, 'What to run ', h('select', { onchange: (e) => load(Number(e.target.value)) }, checks.map((c, i) => h('option', { value: String(i), selected: i === picked }, c.label)))), h('button', { class: 'quiet', onclick: onClose }, 'Close')),
      picked != null && checks[picked] && h('pre', { class: 'code ran' }, h('code', { html: highlight(checks[picked].expr, 'python') })),
      steps.length > 0 && h('div', { class: 'watch-bar' }, box.play, h('button', { class: 'quiet', onclick: () => step(-1) }, 'Back'), h('button', { class: 'quiet', onclick: () => step(1) }, 'Next'), range, count),
      !steps.length && h('p', { class: 'pad' }, data.stopped ? `Could not start tracing: ${data.stopped}` : 'This check did not execute any lines inside your file yet. Click any line below to inspect its syntax, or pick a different check.'),
      now, h('div', { class: 'watch-main' }, list, h('div', { class: 'watch-side' }, steps.length > 0 && vars, say))].filter(Boolean));
    go(0);
  }
  load();
  return { el: box, stop: stopPlay };
}
