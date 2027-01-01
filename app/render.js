import { Marked } from '/vendor/marked/marked.esm.js';
import { h, icon, esc, store, copy, bumpActivity, stack, copyLabel } from '/util.js';
import { run, stop, isBusy } from '/run.js';
import { labs } from '/labs.js';

// ---------- syntax colouring ----------
const KW = {
  python: 'False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case self',
  javascript: 'async await break case catch class const continue default else export extends false finally for from function if import in instanceof let new null of return static switch this throw true try typeof undefined var while yield',
  sql: 'select from where order by limit insert into values update set delete create table index using with as on join left inner and or not null primary key references unique default group having union all extension if exists begin commit alter add column asc desc case when then else end returning policy enable row level security to for',
  bash: 'if then else fi for do done while case esac export cd echo',
};
KW.js = KW.typescript = KW.ts = KW.javascript; KW.py = KW.python; KW.sh = KW.bash;
export function highlight(code, lang = '') {
  const kw = new Set((KW[lang] || '').split(' '));
  const hash = ['python', 'py', 'bash', 'sh', 'yaml', 'toml', 'dockerfile'].includes(lang);
  const comment = hash ? '#[^\\n]*' : lang === 'sql' ? '--[^\\n]*' : KW[lang] ? '\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/' : '(?!)';
  const re = new RegExp(`(${comment})|((?:[rfbRFB]{1,2})?(?:"""[\\s\\S]*?(?:"""|$)|'''[\\s\\S]*?(?:'''|$)|"(?:\\\\.|[^"\\\\\\n])*"?|'(?:\\\\.|[^'\\\\\\n])*'?|\`(?:\\\\.|[^\`\\\\])*\`?))|(\\b\\d[\\d_.]*(?:e-?\\d+)?\\b)|(@?[A-Za-z_][\\w]*)(?=(\\()?)`, 'g');
  let out = '', at = 0;
  for (const m of code.matchAll(re)) {
    out += esc(code.slice(at, m.index));
    const word = lang === 'sql' ? m[4]?.toLowerCase() : m[4];
    const cls = m[1] ? 'c' : m[2] ? 's' : m[3] ? 'n' : kw.has(word) ? 'k' : m[4]?.startsWith('@') || m[5] ? 'f' : '';
    out += cls ? `<span class="t-${cls}">${esc(m[0])}</span>` : esc(m[0]);
    at = m.index + m[0].length;
  }
  return out + esc(code.slice(at));
}

// ---------- editor ----------
const PAIRS = { '(': ')', '[': ']', '{': '}', '"': '"', "'": "'" };
const CLOSERS = new Set(Object.values(PAIRS));
const insertText = (area, text) => {
  if (document.execCommand?.('insertText', false, text)) return;
  area.setRangeText(text, area.selectionStart, area.selectionEnd, 'end');
  area.dispatchEvent(new Event('input', { bubbles: true }));
};
const replaceRange = (area, start, end, text, selStart, selEnd = selStart) => {
  area.setRangeText(text, start, end, 'end');
  area.setSelectionRange(selStart, selEnd);
  area.dispatchEvent(new Event('input', { bubbles: true }));
};
export function errorLineFrom(text) {
  if (!text) return null;
  const matches = [...String(text).matchAll(/line (\d+)/gi)];
  const last = matches.at(-1);
  return last ? Number(last[1]) : null;
}
export function editor(code, lang = 'python', label = 'Code editor') {
  const nums = h('div', { class: 'ed-nums', 'aria-hidden': 'true' });
  const activeBand = h('i', { class: 'ed-active', 'aria-hidden': 'true', hidden: true });
  const errBand = h('i', { class: 'ed-errband', 'aria-hidden': 'true', hidden: true });
  const paint = h('pre', { class: 'paint', 'aria-hidden': 'true' });
  const area = h('textarea', { class: 'area', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', autocorrect: 'off', 'aria-label': `${label}. Press Escape, then Tab, to leave.`, wrap: 'off' });
  const surface = h('div', { class: 'ed-code' }, activeBand, errBand, paint, area);
  const frame = h('div', { class: 'editor has-nums' }, nums, surface);

  let leaving = false, errLine = null, lineCount = 0;
  const commentPrefix = ['javascript', 'js', 'ts', 'typescript'].includes(lang) ? '// ' : ['sql'].includes(lang) ? '-- ' : '# ';

  const updateActive = () => {
    const lineIdx = area.value.slice(0, area.selectionStart).split('\n').length - 1;
    const focused = document.activeElement === area;
    activeBand.hidden = !focused;
    if (focused) activeBand.style.top = `calc(.85rem + ${lineIdx} * 1.44rem)`;
    nums.querySelectorAll('span').forEach((sp, i) => sp.classList.toggle('cur', focused && i === lineIdx));
  };

  const paintNums = (n) => {
    if (n !== lineCount) {
      lineCount = n;
      nums.replaceChildren(...Array.from({ length: n }, (_, i) => h('span', { class: errLine === i + 1 ? 'err' : '' }, `${i + 1}`)));
    } else {
      nums.querySelectorAll('span').forEach((sp, i) => sp.classList.toggle('err', errLine === i + 1));
    }
    if (errLine && errLine >= 1 && errLine <= n) {
      errBand.hidden = false;
      errBand.style.top = `calc(.85rem + ${errLine - 1} * 1.44rem)`;
    } else {
      errBand.hidden = true;
    }
  };

  const draw = () => {
    const val = area.value;
    const n = Math.max(1, val.split('\n').length);
    paint.innerHTML = highlight(val, lang) + '\n';
    area.rows = n;
    paintNums(n);
    updateActive();
  };

  const setErrorLine = (line) => {
    errLine = line && Number.isInteger(line) && line > 0 ? line : null;
    paintNums(Math.max(1, area.value.split('\n').length));
  };

  const indentLines = (dedent) => {
    const v = area.value, s = area.selectionStart, e = area.selectionEnd;
    const lineStart = v.lastIndexOf('\n', s - 1) + 1;
    const lineEndIdx = v.indexOf('\n', e);
    const lineEnd = lineEndIdx < 0 ? v.length : lineEndIdx;
    const block = v.slice(lineStart, lineEnd);
    const lines = block.split('\n');
    let firstDelta = 0, totalDelta = 0;
    const next = lines.map((l, idx) => {
      if (dedent) {
        const m = l.match(/^ {1,4}|\t/);
        const cut = m ? m[0].length : 0;
        if (idx === 0) firstDelta = -cut;
        totalDelta -= cut;
        return l.slice(cut);
      }
      if (idx === 0) firstDelta = 4;
      totalDelta += 4;
      return '    ' + l;
    }).join('\n');
    replaceRange(area, lineStart, lineEnd, next, Math.max(lineStart, s + firstDelta), Math.max(lineStart, e + totalDelta));
  };

  const toggleComment = () => {
    const v = area.value, s = area.selectionStart, e = area.selectionEnd;
    const lineStart = v.lastIndexOf('\n', s - 1) + 1;
    const lineEndIdx = v.indexOf('\n', e);
    const lineEnd = lineEndIdx < 0 ? v.length : lineEndIdx;
    const lines = v.slice(lineStart, lineEnd).split('\n');
    const trim = commentPrefix.trim();
    const allCommented = lines.every((l) => !l.trim() || l.trimStart().startsWith(trim));
    const next = lines.map((l) => {
      if (!l.trim()) return l;
      if (allCommented) return l.replace(new RegExp(`^(\\s*)${trim.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} ?`), '$1');
      return l.replace(/^(\s*)/, `$1${commentPrefix}`);
    }).join('\n');
    replaceRange(area, lineStart, lineEnd, next, lineStart, lineStart + next.length);
  };

  area.value = code;
  area.addEventListener('input', () => { if (errLine) setErrorLine(null); draw(); });
  area.addEventListener('scroll', () => { paint.scrollLeft = area.scrollLeft; });
  for (const ev of ['keyup', 'click', 'focus', 'blur']) area.addEventListener(ev, updateActive);
  area.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { leaving = true; return; }
    if (e.key === 'Tab' && !leaving) {
      e.preventDefault();
      if (e.shiftKey || area.selectionStart !== area.selectionEnd) indentLines(e.shiftKey);
      else insertText(area, '    ');
    } else if (e.key === '/' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      toggleComment();
    } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      area.closest('.snippet, .wb-right')?.querySelector('[data-run]')?.click();
    } else if (e.key === 'Enter') {
      const line = area.value.slice(0, area.selectionStart).split('\n').pop();
      const indent = line.match(/^\s*/)[0] + (/[:{[(]\s*$/.test(line) ? '    ' : '');
      if (indent) { e.preventDefault(); insertText(area, '\n' + indent); }
    } else if (e.key === 'Backspace' && area.selectionStart === area.selectionEnd && area.selectionStart > 0) {
      const pos = area.selectionStart, v = area.value;
      const prev = v[pos - 1], next = v[pos];
      if (PAIRS[prev] && PAIRS[prev] === next) {
        e.preventDefault();
        replaceRange(area, pos - 1, pos + 1, '', pos - 1);
      }
    } else if (!e.ctrlKey && !e.metaKey && !e.altKey && PAIRS[e.key]) {
      const s = area.selectionStart, end = area.selectionEnd, v = area.value, close = PAIRS[e.key];
      if (s !== end) {
        e.preventDefault();
        replaceRange(area, s, end, e.key + v.slice(s, end) + close, s + 1, end + 1);
      } else if (e.key === close && v[s] === close) {
        e.preventDefault();
        area.setSelectionRange(s + 1, s + 1);
      } else if (!v[s] || /[\s)\]}:,]/.test(v[s])) {
        e.preventDefault();
        replaceRange(area, s, s, e.key + close, s + 1);
      }
    } else if (!e.ctrlKey && !e.metaKey && !e.altKey && CLOSERS.has(e.key) && area.selectionStart === area.selectionEnd && area.value[area.selectionStart] === e.key) {
      e.preventDefault();
      area.setSelectionRange(area.selectionStart + 1, area.selectionStart + 1);
    }
    leaving = false;
  });

  // Compact touch/mobile quick-keys bar (CSS hides on wide desktop pointers).
  const quickInsert = (txt, back = 0) => {
    area.focus({ preventScroll: true });
    const s = area.selectionStart, e = area.selectionEnd;
    if (back && s !== e) replaceRange(area, s, e, txt[0] + area.value.slice(s, e) + txt.slice(1), s + 1, e + 1);
    else replaceRange(area, s, e, txt, s + txt.length - back);
  };
  const keysBar = h('div', { class: 'ed-keys', role: 'toolbar', 'aria-label': 'Code quick keys' },
    h('button', { type: 'button', title: 'Indent (Tab)', onmousedown: (e) => e.preventDefault(), onclick: () => { area.focus({ preventScroll: true }); indentLines(false); } }, 'Tab'),
    h('button', { type: 'button', title: 'Outdent (Shift+Tab)', onmousedown: (e) => e.preventDefault(), onclick: () => { area.focus({ preventScroll: true }); indentLines(true); } }, '⇤'),
    ...[['()', '()', 1], ['[]', '[]', 1], ['{}', '{}', 1], [':', ':', 0], ['""', '""', 1], ['#', commentPrefix.trim() + ' ', 0], ['=', ' = ', 0]].map(([lbl, ins, back]) =>
      h('button', { type: 'button', onmousedown: (e) => e.preventDefault(), onclick: () => quickInsert(ins, back) }, lbl)));

  const wrap = h('div', { class: 'ed-shell' }, frame, keysBar);
  draw();
  return {
    el: wrap,
    frame,
    surface,
    nums,
    area,
    setErrorLine,
    clearError: () => setErrorLine(null),
    focus: () => area.focus({ preventScroll: true }),
    get value() { return area.value; },
    set value(v) { area.value = v; errLine = null; draw(); },
  };
}

// ---------- type it yourself ----------
function typeAlong(target, lang, onExit, onDone) {
  const paint = h('pre', { class: 'paint ghosted', 'aria-hidden': 'true' });
  const area = h('textarea', { class: 'area typing', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', wrap: 'off', rows: target.split('\n').length, 'aria-label': `Type this code: ${target}` });
  const info = h('span', { class: 'muted', role: 'status' });
  let misses = 0, last = '';
  const draw = () => {
    const v = area.value;
    let same = 0;
    while (same < v.length && v[same] === target[same]) same++;
    if (v.length > last.length && same < v.length) misses++;
    last = v;
    const bad = v.slice(same);
    paint.innerHTML = highlight(target.slice(0, same), lang)
      + (bad ? `<mark>${esc(bad).replace(/ /g, '·')}</mark>` : '<i class="caret"></i>')
      + `<span class="ghost">${esc(bad ? target.slice(same).split('\n').slice(1).map((l) => '\n' + l).join('') : target.slice(same))}</span>\n`;
    info.textContent = bad ? 'That differs from the original. Backspace to the red mark.' : `${Math.round((same / target.length) * 100)}% typed`;
    if (v === target) { onDone(misses); }
  };
  area.addEventListener('keydown', (e) => {
    const v = area.value, ok = target.startsWith(v);
    if (e.key === 'Escape') { onExit(); return; }
    if (e.key === 'Tab' && ok) {
      const pad = target.slice(v.length).match(/^ +/);
      if (pad) { e.preventDefault(); area.value += pad[0]; draw(); }
    }
    if (e.key === 'Enter' && ok && target[v.length] === '\n') {
      e.preventDefault();
      area.value += target.slice(v.length).match(/^\n+ */)[0]; // blank lines and indentation come free
      draw();
    }
  });
  area.addEventListener('input', draw);
  area.addEventListener('scroll', () => { paint.scrollLeft = area.scrollLeft; });
  const el = h('div', {}, h('div', { class: 'editor' }, paint, area), h('div', { class: 'row pad' }, info, h('button', { class: 'quiet', onclick: onExit }, 'Stop typing')));
  draw();
  return { el, focus: () => area.focus({ preventScroll: true }) };
}

// ---------- runnable console ----------
export function runner(getCode, { lang = 'python', getChecks, onResult, onErrorLine } = {}) {
  const out = h('div', { class: 'out', role: 'log', 'aria-label': 'Output', hidden: true });
  const status = h('span', { class: 'muted run-stat', role: 'status' });
  const runLabel = stack({ idle: [icon('play'), getChecks ? 'Run and check' : 'Run code'], busy: [icon('stop'), 'Stop'] });
  const btn = h('button', { class: 'primary run-btn', type: 'button', 'data-run': true }, runLabel);
  let mine = false;
  btn.addEventListener('click', async () => {
    if (mine) { stop(); return; }
    if (isBusy()) { status.textContent = 'Another snippet is still running.'; return; }
    mine = true;
    onErrorLine?.(null);
    runLabel.show('busy');
    btn.classList.add('busy');
    const t0 = performance.now();
    const banner = h('div', { class: 'out-banner busy' }, h('i', { class: 'out-dot', 'aria-hidden': 'true' }), h('span', {}, lang === 'python' ? 'Starting Python…' : 'Running…'));
    const stream = h('div', { class: 'out-stream' });
    out.hidden = false;
    out.replaceChildren(banner, stream);
    out.scrollIntoView({ block: 'nearest' });
    let lines = 0;
    const add = (kind, text) => { if (++lines <= 1000) stream.append(h('div', { class: kind }, text || ' ')); else if (lines === 1001) stream.append(h('div', { class: 'err' }, 'Output stopped at 1,000 lines.')); };
    const r = await run(getCode(), {
      lang: lang.startsWith('js') || lang.startsWith('java') ? 'javascript' : 'python',
      checks: getChecks?.(),
      onLine: add,
      onState: (s) => {
        status.textContent = s;
        const msg = s.startsWith('Starting') ? 'Starting Python. The first time takes a few seconds.' : s;
        banner.lastChild.textContent = msg;
      },
    });
    mine = false;
    runLabel.show('idle');
    btn.classList.remove('busy');
    status.textContent = '';
    const ms = Math.max(1, Math.round(performance.now() - t0));
    const timing = ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${ms} ms`;
    if (!r.ok) {
      const ln = errorLineFrom(r.text);
      onErrorLine?.(ln);
      banner.className = 'out-banner fail';
      banner.replaceChildren(h('b', {}, ln ? `Error on line ${ln}` : 'Error'), h('small', {}, timing));
      add('err', r.text);
    } else if (r.results?.length) {
      const okN = r.results.filter((c) => c.ok).length, allOk = okN === r.results.length;
      banner.className = `out-banner ${allOk ? 'pass' : 'fail'}`;
      banner.replaceChildren(h('b', {}, allOk ? `All ${okN} checks passed` : `${okN} of ${r.results.length} checks passed`), h('small', {}, timing));
      out.append(h('ul', { class: 'checks' }, r.results.map((c) => h('li', { class: c.ok ? 'pass' : 'fail' }, h('b', {}, icon(c.ok ? 'check' : 'x'), c.ok ? 'Pass' : 'Not yet'), ' ', c.label, c.why && h('code', {}, c.why)))));
    } else {
      banner.className = 'out-banner pass';
      banner.replaceChildren(h('b', {}, 'Ran cleanly'), h('small', {}, timing));
      if (!lines) stream.append(h('div', { class: 'muted' }, 'Finished with no printed output.'));
    }
    out.scrollIntoView({ block: 'nearest' });
    onResult?.(r);
  });
  return { btn, status, out };
}

export function snippet(code, lang, title, runnable, chapter) {
  const names = { python: 'Python', javascript: 'JavaScript', sql: 'SQL', bash: 'Shell', yaml: 'YAML', json: 'JSON', text: 'Text', dockerfile: 'Dockerfile', toml: 'TOML' };
  const body = h('div');
  const ed = runnable ? editor(code, lang, title || 'Snippet') : null;
  const show = () => body.replaceChildren(ed ? ed.el : h('pre', { class: 'code', tabindex: '0' }, h('code', { html: highlight(code, lang) })));
  const r = runnable ? runner(() => ed.value, { lang, onErrorLine: (n) => ed.setErrorLine(n) }) : null;
  const typeBtn = h('button', { class: 'quiet', type: 'button' }, 'Type it');
  const foot = h('div', { class: 'row pad run-foot' }, r && [r.btn, h('kbd', { class: 'wb-kbd' }, 'Ctrl+Enter'), r.status]);
  typeBtn.addEventListener('click', () => {
    typeBtn.hidden = true;
    const exit = () => { typeBtn.hidden = false; show(); foot.hidden = !r; };
    foot.hidden = true;
    const t = typeAlong(code, lang, exit, (misses) => {
      if (ed) ed.value = code;
      exit();
      if (r) { r.status.textContent = `Typed in full, ${misses} slip${misses === 1 ? '' : 's'}. Now run it.`; r.btn.focus({ preventScroll: true }); } else typeBtn.textContent = 'Typed. Again?';
    });
    body.replaceChildren(t.el);
    t.focus();
  });
  const copyBtn = h('button', { class: 'quiet', type: 'button', onclick: () => copy(ed ? ed.value : code, copyBtn) }, copyLabel('Copy'));
  show();
  foot.hidden = !r;
  return h('figure', { class: `snippet${runnable ? ' is-runnable' : ''}` },
    h('figcaption', {}, h('span', { class: 'snip-title' }, title || names[lang] || lang), h('span', { class: 'row snip-tools' },
      typeBtn, copyBtn,
      runnable && h('button', { class: 'quiet', type: 'button', onclick: () => { ed.value = code; if (r) r.out.hidden = true; } }, 'Reset'),
      runnable && h('button', { class: 'quiet', type: 'button', onclick: () => { try { localStorage.setItem('almanac-pad', JSON.stringify({ code: ed.value, lang, from: chapter })); } catch { /* quota or private mode */ } location.hash = '#/playground'; } }, 'Playground'))),
    body, foot, r?.out);
}

// ---------- exercise ----------
export function parseExercise(text) {
  const [task, ...rest] = text.split(/^=== /m);
  const part = Object.fromEntries(rest.map((s) => { const i = s.indexOf('\n'); return [s.slice(0, i).trim(), s.slice(i + 1).replace(/\s+$/, '')]; }));
  return { task, ...part, checks: (part.check || '').split('\n').filter(Boolean).map((l) => { const [label, ...e] = l.split(' :: '); return { label, expr: e.join(' :: ') }; }) };
}
function exercise(text, title, id) {
  const x = parseExercise(text);
  const ed = editor(x.starter, 'python', title);
  const done = h('span', { class: 'done', hidden: !store.get().solved[id] }, icon('check'), 'Solved');
  const reveal = h('div', { hidden: true });
  const r = runner(() => ed.value, { getChecks: () => x.checks, onErrorLine: (n) => ed.setErrorLine(n), onResult: (res) => {
    if (res.ok && res.results.every((c) => c.ok)) { store.save((s) => { s.solved[id] = Date.now(); bumpActivity(s, 'lessons'); }); done.hidden = false; }
  } });
  return h('section', { class: 'snippet exercise' },
    h('figcaption', {}, h('span', {}, `Build it: ${title}`), done),
    h('div', { class: 'pad task', html: md(x.task) }), ed.el,
    h('div', { class: 'row pad' }, r.btn, r.status,
      x.hint && h('button', { class: 'quiet', onclick: () => { reveal.hidden = false; reveal.replaceChildren(h('div', { class: 'pad', html: md(x.hint) })); } }, 'Hint'),
      h('button', { class: 'quiet', onclick: () => { reveal.hidden = false; reveal.replaceChildren(snippet(x.solution, 'python', 'One solution', false)); } }, 'Show a solution'),
      h('button', { class: 'quiet', onclick: () => { ed.value = x.starter; } }, 'Reset')),
    reveal, r.out);
}

// ---------- quiz and review cards ----------
export function parseQuiz(text) {
  return text.trim().split(/\n\s*\n/).map((b) => {
    const q = { q: '', options: [], why: '' };
    for (const l of b.split('\n')) {
      if (l.startsWith('Q: ')) q.q = l.slice(3);
      else if (/^[-+] /.test(l)) { const [opt, ...more] = l.slice(2).split(' > '); q.options.push({ text: opt, reply: more.join(' > '), right: l[0] === '+' }); }
      else if (l.startsWith('> ')) q.why = l.slice(2);
    }
    return q;
  });
}
const DAY = 864e5, GAPS = [1, 3, 7, 16, 35, 80];
export function grade(id, right) {
  store.save((s) => {
    const box = right ? Math.min((s.cards[id]?.box ?? 0) + 1, GAPS.length - 1) : 0;
    s.cards[id] = { box, due: Date.now() + GAPS[box] * DAY };
    bumpActivity(s, String(id).startsWith('term:') ? 'cards' : 'quizzes');
  });
}
export function question(q, id, onAnswer) {
  const why = h('p', { class: 'why', role: 'status' });
  const buttons = q.options.map((o) => h('button', { class: 'option', html: mdInline(o.text), onclick: (e) => {
    buttons.forEach((b, i) => { b.disabled = true; if (q.options[i].right) b.classList.add('right'); });
    if (!o.right) e.currentTarget.classList.add('wrong');
    const detail = [o.reply && mdInline(o.reply), q.why && mdInline(q.why)].filter(Boolean).join(' ');
    why.innerHTML = `<b>${o.right ? 'Right.' : 'Not quite.'}</b> ${detail}`;
    grade(id, o.right);
    onAnswer?.(o.right);
  } }));
  return h('div', { class: 'question' }, h('p', { class: 'ask', html: mdInline(q.q) }), h('div', { class: 'options' }, buttons), why);
}

function flow(text, title) {
  const rows = text.trim().split('\n').filter(Boolean).map((row) => row.split(' -> ').map((s) => {
    const [name, detail] = s.split(' | ');
    return { name: name.trim(), detail: detail ? detail.trim() : '' };
  }));
  const items = [];
  let at = -1, timer = null;
  const readout = h('p', { class: 'flow-say muted', 'aria-live': 'polite' });
  const stopPlay = () => { if (timer) { clearInterval(timer); timer = null; playLabel.show('play'); playBtn.setAttribute('aria-pressed', 'false'); } };
  const paint = () => {
    fig.classList.toggle('active', at >= 0);
    items.forEach(({ li }, idx) => {
      li.classList.toggle('on', idx === at);
      li.classList.toggle('been', at >= 0 && idx < at);
      li.setAttribute('aria-current', idx === at ? 'step' : 'false');
    });
    if (at >= 0) {
      const cur = items[at];
      readout.replaceChildren(h('b', {}, `${at + 1} / ${items.length} · ${cur.name}`), cur.detail ? `: ${cur.detail}` : '');
    } else readout.textContent = '';
    stepLabel.show(at >= items.length - 1 ? 'replay' : at < 0 ? 'step' : 'next');
    resetBtn.style.visibility = at < 0 ? 'hidden' : '';
  };
  const stepLabel = stack({ step: ['Step', icon('right', 'end')], next: ['Next', icon('right', 'end')], replay: [icon('repeat'), 'Replay'] });
  const playLabel = stack({ play: 'Play', pause: 'Pause' });
  const stepBtn = h('button', { class: 'quiet', type: 'button', onclick: () => { stopPlay(); at = at >= items.length - 1 ? 0 : at + 1; paint(); } }, stepLabel);
  const playBtn = h('button', { class: 'quiet', type: 'button', 'aria-pressed': 'false', onclick: () => {
    if (timer) return stopPlay();
    if (at < 0 || at >= items.length - 1) { at = 0; paint(); }
    playLabel.show('pause'); playBtn.setAttribute('aria-pressed', 'true');
    timer = setInterval(() => { if (!fig.isConnected || at >= items.length - 1) return stopPlay(); at++; paint(); }, 1600);
  } }, playLabel);
  const resetBtn = h('button', { class: 'quiet', type: 'button', onclick: () => { stopPlay(); at = -1; paint(); } }, 'Reset');
  const lists = rows.map((row) => h('ol', {}, row.map((st) => {
    const idx = items.length;
    const go = () => { stopPlay(); at = at === idx ? -1 : idx; paint(); };
    const li = h('li', { tabindex: '0', role: 'button', onclick: (e) => { if (!e.target.closest('button,a')) go(); }, onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } } },
      h('i', { class: 'fl-n', 'aria-hidden': 'true' }, `${idx + 1}`),
      h('b', {}, st.name),
      st.detail && h('span', {}, st.detail));
    items.push({ li, ...st });
    return li;
  })));
  const head = (title || items.length > 2) && h('figcaption', {},
    h('span', {}, title || 'Flow'),
    items.length > 2 && h('span', { class: 'flow-ctl' }, playBtn, stepBtn, resetBtn));
  const fig = h('figure', { class: 'flow' }, head, lists, items.length > 2 && readout);
  paint();
  return fig;
}
const NOTES = { production: 'At work', pitfall: 'What can go wrong', contexttrace: 'In the projects', idea: 'Rule of thumb', tip: 'Tip', dated: 'Will change' };
let termLinker = (s) => s, termPlainer = (s) => s;
export function setTermLinker(link, plain) { termLinker = link; termPlainer = plain; }
const TERM_G = /\[\[([a-z][a-z0-9-]*)(?:\|([^\]]+))?\]\]/g;
function hydrateTerms(root) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), hits = [];
  for (let n; (n = w.nextNode());) {
    if (!n.nodeValue.includes('[[') || n.parentElement?.closest('code,pre,script,style,button,a')) continue;
    hits.push(n);
  }
  for (const n of hits) {
    let html = '', at = 0;
    for (const m of n.nodeValue.matchAll(TERM_G)) {
      html += esc(n.nodeValue.slice(at, m.index)) + termLinker(m[0]);
      at = m.index + m[0].length;
    }
    if (!at) continue;
    const span = document.createElement('span');
    span.innerHTML = html + esc(n.nodeValue.slice(at));
    n.replaceWith(...span.childNodes);
  }
}
export const stripTermsOutsideCode = (s) => s.replace(/(```[\s\S]*?```|`[^`\n]+`)|(\[\[[a-z][a-z0-9-]*(?:\|[^\]]+)?\]\])/g, (m, code, term) => (code ? code : termPlainer(term)));

// ---------- markdown ----------
const plain = new Marked();
export const md = (s) => plain.parse(s);
export const mdInline = (s) => plain.parseInline(s);
const slugify = (s) => s.toLowerCase().replace(/<[^>]+>/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Model output is not trusted: raw HTML is shown as text and only web links are kept.
const guarded = new Marked({ renderer: {
  html: ({ text }) => esc(text),
  image: ({ text }) => esc(text),
  link({ href, tokens }) { const t = this.parser.parseInline(tokens); return /^https?:\/\//.test(href) ? `<a href="${esc(href)}" target="_blank" rel="noopener">${t}</a>` : t; },
  code: ({ text, lang }) => `<pre class="code"><code>${highlight(text, (lang || '').split(' ')[0])}</code></pre>`,
} });
export const safe = (s) => guarded.parse(s);

function quizSection(text, slug, startIdx) {
  const qs = parseQuiz(text);
  const wrap = h('section', { class: 'quiz' });
  const mount = () => {
    let answered = 0, right = 0;
    const stat = h('span', { class: 'fc-stat' }, `0 of ${qs.length} answered`);
    const fill = h('i', { style: 'width:0%' });
    const summary = h('div', { class: 'quiz-done', hidden: true });
    const items = qs.map((q, k) => question(q, `${slug}#${startIdx + k}`, (ok) => {
      answered++;
      if (ok) right++;
      stat.textContent = `${answered} of ${qs.length} answered · ${right} right`;
      fill.style.width = `${Math.round((answered / Math.max(1, qs.length)) * 100)}%`;
      if (answered === qs.length) {
        const missed = qs.length - right;
        summary.hidden = false;
        summary.replaceChildren(
          h('b', {}, missed === 0 ? `All ${qs.length} right.` : `${right} of ${qs.length} right.`),
          h('p', {}, missed === 0
            ? 'All of these will come back in Review after a while, so that you don’t forget them.'
            : `${missed === 1 ? 'The question you missed is' : `The ${missed} questions you missed are`} queued for tomorrow’s Review so ${missed === 1 ? 'it sticks' : 'they stick'}.`),
          h('div', { class: 'row' },
            h('button', { class: 'quiet', type: 'button', onclick: mount }, 'Retry quiz'),
            h('a', { class: 'quiet', href: '#/review' }, 'Open Review')));
      }
    }));
    wrap.replaceChildren(
      h('div', { class: 'quiz-head' }, h('h3', {}, 'Check yourself'), stat),
      h('div', { class: 'fc-prog', 'aria-hidden': 'true' }, fill),
      ...items,
      summary);
  };
  mount();
  return wrap;
}

export function renderPage(body, slug, { extractQuizzes = false } = {}) {
  const blocks = [], quizItems = [];
  let quizzes = 0, exercises = 0, labCount = 0;
  const m = new Marked({ renderer: {
    code({ text, lang }) {
      const [kind, ...rest] = (lang || 'text').split(' ');
      blocks.push(() => {
        if (kind === 'quiz') {
          const start = quizzes, qs = parseQuiz(text);
          quizzes += qs.length;
          qs.forEach((q, k) => quizItems.push({ q, id: `${slug}#${start + k}` }));
          return extractQuizzes ? null : quizSection(text, slug, start);
        }
        if (kind === 'exercise') return exercise(text, rest.join(' '), `${slug}#${exercises++}`);
        if (kind === 'flow') return flow(text, rest.join(' '));
        if (kind === 'note') { const nEl = h('aside', { class: `note ${rest[0]}` }, NOTES[rest[0]] && h('p', { class: 'kind' }, icon({ production: 'server', pitfall: 'alert', tip: 'hint' }[rest[0]] || 'code'), NOTES[rest[0]]), rest.length > 1 && h('h3', {}, rest.slice(1).join(' ')), h('div', { html: md(text) })); hydrateTerms(nEl); return nEl; }
        if (kind === 'lab') { labCount++; const lab = labs[rest[0]]; return h('section', { class: 'lab', 'aria-label': `Lab: ${lab.title}` }, h('h3', {}, lab.title), h('p', {}, lab.intro), lab.mount()); }
        const runnable = rest[0] === 'run';
        return snippet(text, kind, rest.slice(runnable ? 1 : 0).join(' '), runnable, slug);
      });
      return `<div data-block="${blocks.length - 1}"></div>`;
    },
    heading({ tokens, depth }) { const t = this.parser.parseInline(tokens); return `<h${depth} id="${slugify(t)}">${t}</h${depth}>`; },
    table(token) { return `<div class="scroll" tabindex="0">${plain.parser([token])}</div>`; },
  } });
  const el = h('div', { class: 'prose', html: m.parse(body) });
  hydrateTerms(el);
  for (const slot of [...el.querySelectorAll('[data-block]')]) {
    const node = blocks[slot.dataset.block]();
    if (node) slot.replaceWith(node); else slot.remove();
  }
  return { el, labCount, quizItems };
}

// ---------- single-file download ----------
export function exportHtml(pages, title) {
  const m = new Marked({ renderer: { code({ text, lang }) {
    const [kind, ...rest] = (lang || 'text').split(' ');
    const name = esc(rest.filter((w) => w !== 'run').join(' '));
    if (kind === 'quiz') return parseQuiz(text).map((q) => `<div class="box"><p><b>${mdInline(q.q)}</b></p><ul>${q.options.map((o) => `<li>${mdInline(o.text)}</li>`).join('')}</ul><details><summary>Answer</summary><p>${q.options.filter((o) => o.right).map((o) => `${mdInline(o.text)}${o.reply ? `. ${mdInline(o.reply)}` : ''}`).join('; ')}. ${mdInline(q.why)}</p></details></div>`).join('');
    if (kind === 'exercise') { const x = parseExercise(text); return `<div class="box"><h3>Build it: ${name}</h3>${md(x.task)}<pre>${highlight(x.starter, 'python')}</pre><details><summary>One solution</summary><pre>${highlight(x.solution, 'python')}</pre></details></div>`; }
    if (kind === 'flow') return `<p class="box">${text.trim().split('\n').map((r) => r.split(' -> ').map((s) => esc(s.replace(' | ', ': '))).join(' &rarr; ')).join('<br>')}</p>`;
    if (kind === 'note') { const kindLabel = NOTES[rest[0]] || ''; const head = [kindLabel, rest.length > 1 ? esc(rest.slice(1).join(' ')) : ''].filter(Boolean).join(': '); return `<div class="box">${head ? `<b>${head}</b>` : ''}${md(stripTermsOutsideCode(text))}</div>`; }
    if (kind === 'lab') return `<p class="box">Interactive lab, available in Almanac: <b>${labs[rest[0]].title}</b>. ${labs[rest[0]].intro}</p>`;
    return `${name ? `<p class="cap">${name}</p>` : ''}<pre>${highlight(text, kind)}</pre>`;
  } } });
  const css = 'body{font:17px/1.6 "Atkinson Hyperlegible Next","Atkinson Hyperlegible",Verdana,sans-serif;max-width:46rem;margin:2rem auto;padding:0 1rem;color:#16211c}h1,h2,h3{line-height:1.2}pre{font:13.5px/1.55 ui-monospace,Consolas,monospace;background:#f1f5f0;padding:1rem;overflow:auto;border-radius:6px;white-space:pre-wrap}code{font-family:ui-monospace,Consolas,monospace;font-size:.9em}.box{background:#eaf2e9;padding:1rem;border-radius:6px;margin:1.2rem 0}table{border-collapse:collapse}td,th{border:1px solid #bccabb;padding:.4rem .6rem;text-align:left;vertical-align:top}.cap{margin-bottom:-.6rem;font-weight:600}.t-c{color:#5d6b62}.t-s{color:#8a4a00}.t-k{color:#2743c9}.t-n{color:#a5330f}article+article{break-before:page;margin-top:5rem}@media print{details>*{display:block}}';
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(title)}</title><style>${css}</style>${pages.length > 1 ? `<h1>${esc(title)}</h1><ol>${pages.map((p) => `<li><a href="#${p.slug}">${esc(p.title)}</a></li>`).join('')}</ol>` : ''}${pages.map((p) => `<article id="${p.slug}"><h1>${esc(p.title)}</h1><p>${esc(p.summary)}</p>${m.parse(stripTermsOutsideCode(p.body))}</article>`).join('')}</html>`;
}
