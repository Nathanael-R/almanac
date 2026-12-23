import { h, store, download, copy, Index } from '/util.js';
import { renderPage, editor, runner, question, grade, parseQuiz, md, safe, exportHtml } from '/render.js';
import { setup, home, stepPage, projectPage, scratchPage, termsPage, buildNav, projectView, terms, termCard, plainStep, plainGlossary, findTerms, linkTerms, drawing, pictures, places, bookMap, bookIndex } from '/build.js';
import { kinds } from '/pictures.js';
import { explainers } from '/explain.js';
import { setupPractice, quizPage, practiseAhead, roadmapPage, further } from '/practice.js';
import { renderUI, liveReply, UI_GUIDE } from '/ui.js';
import { answer } from '/answer.js';
import { books, importBook, removeBook, quotesFor, parseRefs, quoteBox, termQuote } from '/book.js';

const $ = (s) => document.querySelector(s);
const main = $('#main'), nav = $('#nav');
const M = await (await fetch('/api/manifest')).json();
const order = [...new Set(M.chapters.map((c) => c.part))];
M.chapters.sort((a, b) => order.indexOf(a.part) - order.indexOf(b.part) || a.n - b.n);
const all = [...M.chapters.map((c) => ({ ...c, kind: 'c' })), ...M.projects.map((p) => ({ ...p, kind: 'p' }))];
const steps = M.steps.map((s) => ({ ...s, kind: 's', summary: s.gives }));
const builds = M.builds.map((b) => ({ ...b, kind: 'b' }));
const everything = [...builds, ...steps, ...all];
const parts = [...new Set(M.chapters.map((c) => c.part))].map((name) => ({ name, chapters: M.chapters.filter((c) => c.part === name) }));
const link = (x) => x.kind === 't' ? `#/terms/${x.slug}` : `#/${x.kind || 'c'}/${x.slug}`;
const isRead = (slug) => Boolean(store.get().read[slug]);

const bodies = new Map();
async function body(x) {
  if (!bodies.has(x.url)) {
    const res = await fetch(x.url);
    if (!res.ok) throw new Error(`Could not load “${x.title}”.`);
    bodies.set(x.url, (await res.text()).replace(/\r\n/g, '\n').replace(/^---\n[\s\S]*?\n---\n/, ''));
  }
  return bodies.get(x.url);
}
const stagesOf = (text) => [...text.matchAll(/^## Stage (\d+)/gm)].length;
const setTitle = (t) => { document.title = t ? `${t} · Fieldbook` : 'Fieldbook'; };

// ---------- the build list ----------
function drawNav(slug) { buildNav(nav, slug); }
const due = () => Object.entries(store.get().cards).filter(([, c]) => c.due <= Date.now()).map(([id]) => id);
function drawDue() { const n = due().length; $('#due').hidden = !n; $('#due').textContent = n; }

// ---------- pages ----------
// ---------- the panel beside the page: your project running, or a term ----------
const dock = {
  step: null, sys: null, term: false, stale: false,
  show(el, title) {
    const p = $('#dock'); if (!p.hidden && !p.contains(document.activeElement)) dock.from = document.activeElement; if (p.hidden) dock.from = document.activeElement;
    dock.term = true; p.hidden = false; document.body.classList.add('docked', 'term-open');
    const back = h('button', { class: 'quiet', onclick: () => dock.back() }, dock.step ? 'Back to your project' : 'Close');
    p.replaceChildren(h('div', { class: 'dock-top' }, back), el); p.scrollTop = 0; p.setAttribute('aria-label', title);
    back.focus({ preventScroll: true });
  },
  // The same project keeps its panel from step to step, so whatever you typed there stays.
  project(step) { const same = false; dock.step = step; if (!same) dock.sys = projectView(step); dock.open(); },
  open() { dock.term = false; document.body.classList.remove('term-open'); document.body.classList.add('docked'); const p = $('#dock'); p.hidden = false; p.setAttribute('aria-label', 'Your project'); p.replaceChildren(dock.sys.el); if (dock.stale) dock.refresh(); },
  refresh() { dock.stale = dock.term; if (dock.step && !dock.term) { if (dock.sys.refresh) dock.sys.refresh(); else { dock.sys = projectView(dock.step); dock.open(); } dock.sys.ask(); } drawNav(page?.x.slug); },
  back() { if (dock.step) dock.open(); else dock.clear(); dock.from?.isConnected && dock.from.focus({ preventScroll: true }); },
  clear() { dock.step = null; dock.sys = null; dock.term = false; $('#dock').hidden = true; $('#dock').replaceChildren(); document.body.classList.remove('docked', 'term-open'); },
};
setup({ M, body: (x) => body(x), dock, openTutor: (q) => openTutor(q) });
setupPractice({ M, body: (x) => body(x) });

function theory() {
  setTitle('Theory');
  const usedBy = (slug) => M.steps.filter((st) => st.deep.includes(slug));
  main.replaceChildren(h('div', { class: 'home' }, h('header', { class: 'plainhead' }, h('h1', {}, 'Theory'), h('p', { class: 'lede' }, 'The projects open the sections they need. This is all of it, for looking something up or going further.')),
    h('div', { class: 'parts' }, parts.map((p) => h('section', {}, h('h2', {}, p.name), h('ul', {}, p.chapters.map((c) => h('li', {}, h('a', { href: link(c), class: isRead(c.slug) ? 'read' : '' }, c.title), h('p', {}, usedBy(c.slug).length ? ['You use it in ', usedBy(c.slug).slice(0, 2).map((st, i) => [i ? ' and ' : '', h('a', { href: `#/s/${st.slug}` }, st.title.charAt(0).toLowerCase() + st.title.slice(1))])] : c.summary)))))))));
}

let page = null;
const usedIn = (slug) => { const list = M.steps.filter((st) => st.deep.includes(slug)); return list.length > 0 && h('p', { class: 'usedin' }, 'You use this in: ', list.map((st, i) => [i ? ', ' : '', h('a', { href: `#/s/${st.slug}` }, st.title)])); };
async function chapter(x) {
  setTitle(x.title);
  const text = await body(x);
  page = { x, text };
  store.save((s) => { s.last = x.slug; });
  const { el } = renderPage(text, x.slug);
  for (const head of el.querySelectorAll('h2')) { const names = places.chapter[`${x.slug}#${head.textContent.trim()}`]; if (names) (head.nextElementSibling || head).after(...names.map((n) => drawing(n))); }
  const refs = parseRefs(x.book), isProject = x.kind === 'p';
  const i = all.findIndex((y) => y.slug === x.slug), prev = all[i - 1], next = all[i + 1];
  const done = h('button', { class: 'primary', onclick: () => { store.save((s) => { if (s.read[x.slug]) delete s.read[x.slug]; else s.read[x.slug] = Date.now(); }); label(); } });
  const label = () => { done.textContent = isRead(x.slug) ? 'Done. Mark as not done' : isProject ? 'Mark project as finished' : 'Mark chapter as done'; };
  label();
  const note = h('textarea', { id: 'note', rows: '5', placeholder: 'What would you tell yourself in six months?', oninput: () => store.save((s) => { s.notes[x.slug] = note.value; }) });
  note.value = store.get().notes[x.slug] || '';

  if (isProject) for (const head of el.querySelectorAll('h2')) {
    const m = head.textContent.match(/^Stage (\d+)/);
    if (!m) continue;
    const key = `${x.slug}#${m[1]}`, box = h('input', { type: 'checkbox', checked: Boolean(store.get().stages[key]), onchange: () => store.save((s) => { s.stages[key] = box.checked; }) });
    head.after(h('label', { class: 'tick stage' }, box, `I have finished stage ${m[1]}`));
  }
  const heads = [...el.querySelectorAll('h2')];
  main.replaceChildren(h('article', { class: 'page' },
    h('header', {}, !isProject && usedIn(x.slug), h('p', { class: 'where' }, isProject ? `Real-world brief · ${x.level} · ${x.time}` : `${x.part} · ${x.minutes} min`), h('h1', {}, x.title), h('p', { class: 'lede' }, x.summary),
      isProject && x.needs && h('p', { class: 'needs' }, 'Theory behind it: ', x.needs.split(',').map((s) => M.chapters.find((c) => c.slug === s.trim())).filter(Boolean).map((c, n) => [n ? ', ' : '', h('a', { href: link(c) }, c.title)])),
      refs.length > 0 && h('p', { class: 'needs' }, 'Read alongside: ', h('cite', {}, 'AI Engineering'), ' by Chip Huyen, ', refs.map((r) => `chapter ${r.ch}, pages ${r.from}${r.to === r.from ? '' : `–${r.to}`}`).join('; '))),
    h('div', { class: 'cols-page' }, h('div', {}, el, !isProject && further((l) => l.kind === 'chapter' && l.slug === x.slug),
      h('section', { class: 'finish' }, h('label', { for: 'note' }, 'Your notes on this chapter'), note, h('div', { class: 'row' }, done,
        h('button', { class: 'quiet', onclick: () => download(`${x.slug}.html`, exportHtml([{ ...x, body: text }], x.title), 'text/html') }, 'Download as web page'),
        h('button', { class: 'quiet', onclick: () => download(`${x.slug}.md`, `# ${x.title}\n\n${x.summary}\n${text}${note.value ? `\n## My notes\n\n${note.value}\n` : ''}`, 'text/markdown') }, 'Markdown'),
        h('button', { class: 'quiet', onclick: () => print() }, 'Print or save as PDF'))),
      h('nav', { class: 'turn', 'aria-label': 'Previous and next' }, prev ? h('a', { href: link(prev) }, h('small', {}, 'Previous'), prev.title) : h('span'), next && h('a', { href: link(next) }, h('small', {}, 'Next'), next.title))),
    h('nav', { class: 'toc', 'aria-label': 'On this page' }, h('p', {}, 'On this page'), h('ul', {}, heads.map((d) => h('li', {}, h('a', { href: '#', onclick: (e) => { e.preventDefault(); d.scrollIntoView(); d.tabIndex = -1; d.focus({ preventScroll: true }); } }, d.textContent))))))));

  // Weave in passages from the reader's own book, one per section at most: the four strongest matches, or none.
  if (!(await books()).length || page.x !== x) return;
  const used = new Set();
  const picks = [];
  for (const head of heads) {
    if (/^(Where this|Remember|Stage \d)/.test(head.textContent)) continue;
    let last = head, words = '';
    for (let n = head.nextElementSibling; n && n.tagName !== 'H2'; n = n.nextElementSibling) { if (n.tagName === 'P') { words += ' ' + n.textContent; last = n; } }
    if (last === head) continue;
    const q = await quotesFor(`${head.textContent} ${x.terms || ''}`, words.slice(0, 400), { refs, used });
    if (q) picks.push([q, last]);
  }
  if (page.x === x) for (const [q, last] of picks.sort((a, b) => b[0].score - a[0].score).slice(0, 4)) last.after(quoteBox(q));
}

function playground() {
  setTitle('Playground');
  let from = null;
  try { from = JSON.parse(sessionStorage.getItem('pad')); } catch { /* start fresh */ }
  let lang = from?.lang === 'js' ? 'javascript' : from?.lang || 'python';
  const first = { python: '# Ctrl+Enter runs this. numpy and pandas also work the first time you are online.\nprompt = "Summarise this ticket: {ticket}"\nprint(prompt.format(ticket="The export button does nothing"))\n', javascript: '// Ctrl+Enter runs this. await works at the top level.\nconst reply = await Promise.resolve("streamed text");\nconsole.log(reply.split(" "));\n' };
  const host = h('div', { class: 'snippet pad-big' });
  let ed;
  const list = h('ul', { class: 'saved' });
  const mount = (code) => {
    ed = editor(code, lang, 'Playground');
    const r = runner(() => ed.value, { lang });
    ed.area.addEventListener('input', () => sessionStorage.setItem('pad', JSON.stringify({ code: ed.value, lang, from: from?.from })));
    const name = h('input', { type: 'text', id: 'name', placeholder: 'Name this snippet' });
    host.replaceChildren(h('figcaption', {}, h('span', {}, h('label', { for: 'lang' }, 'Language '), h('select', { id: 'lang', onchange: (e) => { lang = e.target.value; mount(first[lang]); } }, [['python', 'Python'], ['javascript', 'JavaScript']].map(([v, t]) => h('option', { value: v, selected: v === lang }, t))))),
      ed.el, h('div', { class: 'row pad' }, r.btn, r.status, h('span', { class: 'grow' }), h('label', { for: 'name', class: 'sr' }, 'Snippet name'), name,
        h('button', { class: 'quiet', onclick: () => { store.save((s) => { s.snippets.unshift({ name: name.value.trim() || `Snippet ${s.snippets.length + 1}`, code: ed.value, lang, at: Date.now() }); }); name.value = ''; saved(); } }, 'Save'),
        h('button', { class: 'quiet', onclick: () => download(`snippet.${lang === 'python' ? 'py' : 'js'}`, ed.value) }, 'Download')), r.out);
  };
  const saved = () => list.replaceChildren(...(store.get().snippets.length ? store.get().snippets.map((s) => h('li', {}, h('button', { class: 'quiet', onclick: () => { lang = s.lang; mount(s.code); scrollTo(0, 0); } }, s.name), h('small', {}, s.lang === 'python' ? 'Python' : 'JavaScript'), h('button', { class: 'quiet', 'aria-label': `Delete ${s.name}`, onclick: () => { store.save((st) => { st.snippets = st.snippets.filter((y) => y.at !== s.at); }); saved(); } }, 'Delete'))) : [h('li', { class: 'muted' }, 'Nothing saved yet.')]));
  mount(from?.code || first[lang]);
  saved();
  main.replaceChildren(h('div', { class: 'page plain' }, h('header', {}, h('h1', {}, 'Playground'), h('p', { class: 'lede' }, 'Code runs inside this browser tab, not on your computer or a server. The first Python run takes a few seconds to start.')), host, h('h2', {}, 'Saved snippets'), list));
}

async function review() {
  setTitle('Review');
  const box = h('div'), total = due().length;
  main.replaceChildren(h('div', { class: 'page plain' }, h('header', {}, h('h1', {}, 'Review'), h('p', { class: 'lede' }, 'The terms and questions you have met come back just before you would forget them.')), box, practiseAhead()));
  const step = async () => {
    const id = due()[0];
    if (!id) {
      const soon = Math.min(...Object.values(store.get().cards).map((c) => c.due));
      box.replaceChildren(h('p', {}, Number.isFinite(soon) ? `Nothing is due. The next question comes back on ${new Date(soon).toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long' })}.` : 'Open a term while you build and it comes back here the next day, as something a colleague says to you.'), h('p', {}, h('a', { href: '#/' }, 'Back to the projects')));
      return;
    }
    if (id.startsWith('term:')) {
      const t = terms.get(id.slice(5));
      if (!t) { store.save((s) => { delete s.cards[id]; }); return step(); }
      const answer = (right) => { grade(id, right); step(); };
      const show = h('button', { class: 'primary', onclick: () => { const yes = h('button', { class: 'primary', onclick: () => answer(true) }, 'I knew it'); show.replaceWith(h('div', { class: 'flip' }, termCard(t), h('div', { class: 'row' }, yes, h('button', { class: 'quiet', onclick: () => answer(false) }, 'Not yet')))); yes.focus({ preventScroll: true }); } }, 'Show the meaning');
      box.replaceChildren(h('p', { class: 'muted' }, `${due().length} due`), h('p', {}, 'Someone at work says:'), h('p', { class: 'say-it' }, `“${t.heard}”`), h('p', {}, 'What do they mean, and what would you answer?'), show);
      show.focus({ preventScroll: true });
      return;
    }
    const [slug, n] = id.split('#'), x = all.find((y) => y.slug === slug);
    const q = x && [...(await body(x)).matchAll(/^```quiz\n([\s\S]*?)^```/gm)].flatMap((m) => parseQuiz(m[1]))[n];
    if (!q) { store.save((s) => { delete s.cards[id]; }); return step(); }
    const go = h('button', { class: 'primary', hidden: true, onclick: step }, 'Next question');
    box.replaceChildren(h('p', { class: 'muted' }, `${due().length} due · from `, h('a', { href: link(x) }, x.title)), h('section', { class: 'quiz' }, question(q, id, () => { go.hidden = false; go.focus({ preventScroll: true }); })), go);
  };
  await step();
  return total;
}

async function library() {
  setTitle('Library');
  const shelf = h('div'), status = h('p', { role: 'status', class: 'muted' });
  const input = h('input', { type: 'file', id: 'file', accept: '.pdf,.epub,.txt,.md', onchange: async () => {
    const f = input.files[0];
    if (!f) return;
    input.disabled = true;
    try { const b = await importBook(f, (t) => { status.textContent = t; }); status.textContent = `Added “${b.title}”: ${b.passages.length.toLocaleString('en')} passages. Open any theory page to see it quoted.`; } catch (e) { status.textContent = `That file was not added. ${e.message}`; }
    input.disabled = false; input.value = '';
    draw();
  } });
  const index = h('div');
  const draw = async () => { index.replaceChildren(bookIndex()); shelf.replaceChildren(...(await books()).map((b) => h('div', { class: 'book' }, h('b', {}, b.title), h('small', {}, `${b.passages.length.toLocaleString('en')} passages`), h('button', { class: 'quiet', onclick: async (e) => { if (e.target.dataset.sure) { await removeBook(b.id); draw(); } else { e.target.dataset.sure = 1; e.target.textContent = 'Remove for good?'; } } }, 'Remove')))); };
  await draw();
  const off = h('p', { class: 'muted', role: 'status' });
  const cached = async () => { const c = 'caches' in window && await caches.open('fieldbook-6'); return c ? { text: Boolean(await c.match(M.chapters.at(-1).url)), python: Boolean(await c.match('/vendor/pyodide/pyodide.asm.wasm')) } : {}; };
  const describe = async () => { const c = await cached(); off.textContent = c.text && c.python ? 'Everything is saved in this browser, including Python. The book opens even when the server is stopped.' : c.text ? 'All text is saved in this browser. Python is not saved yet.' : 'Not saved yet.'; };
  describe();
  const saveAll = h('button', { class: 'primary', onclick: async () => {
    saveAll.disabled = true; off.textContent = 'Saving about 20 MB…';
    try {
      const c = await caches.open('fieldbook-6');
      await c.addAll(['/api/manifest', '/api/project', ...everything.map((x) => x.url), ...['pyodide.mjs', 'pyodide.asm.mjs', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json'].map((f) => `/vendor/pyodide/${f}`), '/vendor/pdfjs/pdf.min.mjs', '/vendor/pdfjs/pdf.worker.min.mjs']);
      const { version } = await import('/vendor/pyodide/pyodide.mjs');
      const lock = await (await fetch('/vendor/pyodide/pyodide-lock.json')).json();
      await c.add(`https://cdn.jsdelivr.net/pyodide/v${version}/full/${lock.packages.numpy.file_name}`).catch(() => {});  // needs the internet once
      await describe();
    } catch (e) { off.textContent = `Saving stopped: ${e.message}`; }
    saveAll.disabled = false;
  } }, 'Save everything for offline');
  const getAll = async (list) => Promise.all(list.map(async (x) => ({ ...x, body: x.kind === 't' ? plainGlossary() : x.kind === 's' || x.kind === 'b' ? plainStep(await body(x)) : await body(x) })));
  const build = [...builds.flatMap((b) => [b, ...steps.filter((s) => s.project === b.slug)]), { kind: 't', slug: 'terms', title: 'Terms', summary: 'What people at work mean when they say it.' }];
  const which = h('select', { id: 'which' }, h('option', { value: 'build' }, 'All projects and terms'), h('option', { value: '*' }, 'Everything'), builds.map((b) => h('option', { value: `b:${b.slug}` }, `Project: ${b.title}`)), parts.map((p) => h('option', { value: p.name }, `Theory: ${p.name}`)), h('option', { value: 'projects' }, 'Real-world briefs'));
  const restore = h('input', { type: 'file', id: 'restore', accept: '.json', onchange: async () => { try { const d = JSON.parse(await restore.files[0].text()); if (typeof d.read !== 'object') throw 0; store.replace(d); backup.textContent = 'Progress restored.'; } catch { backup.textContent = 'That file is not a Fieldbook backup.'; } } });
  const backup = h('p', { class: 'muted', role: 'status' });
  const theme = h('select', { id: 'theme', onchange: () => { store.save((s) => { s.theme = theme.value; }); if (theme.value) document.documentElement.dataset.theme = theme.value; else delete document.documentElement.dataset.theme; } }, [['', 'Match my computer'], ['light', 'Light'], ['dark', 'Dark']].map(([v, t]) => h('option', { value: v, selected: v === (store.get().theme || '') }, t)));
  main.replaceChildren(h('div', { class: 'page plain library' }, h('header', {}, h('h1', {}, 'Library')),
    h('section', {}, h('h2', {}, 'Your books'), h('p', {}, 'Add a book and its passages appear in the lessons, the terms, the theory and your answers from Ask, and every project gets a reading list. It is read here and stays in this browser: nothing is uploaded, and quotes are left out of downloads.'), shelf, h('label', { for: 'file' }, 'Add a PDF, EPUB or text file'), input, status),
    index,
    h('section', {}, h('h2', {}, 'Saved passages'), store.get().pins.length ? store.get().pins.map(quoteBox) : h('p', { class: 'muted' }, 'Press Save on a quote to keep it here.')),
    h('section', {}, h('h2', {}, 'Read offline'), off, saveAll),
    h('section', {}, h('h2', {}, 'Download'), h('p', {}, 'One file that opens anywhere, on a phone or with no internet. Runnable code and labs become plain text.'), h('div', { class: 'row' }, h('label', { for: 'which' }, 'What to download'), which, h('button', { class: 'quiet', onclick: async () => { const v = which.value, list = v === '*' ? [...build, ...all] : v === 'build' ? build : v === 'projects' ? M.projects : v.startsWith('b:') ? [...builds, ...steps].filter((x) => `b:${x.project || x.slug}` === v) : M.chapters.filter((c) => c.part === v); download('fieldbook.html', exportHtml(await getAll(list), v === '*' ? 'Fieldbook' : v === 'build' ? 'Fieldbook projects' : v === 'projects' ? 'Real-world briefs' : v.startsWith('b:') ? builds.find((b) => `b:${b.slug}` === v).title : v), 'text/html'); } }, 'Download'))),
    h('section', {}, h('h2', {}, 'Your progress'), h('p', {}, 'Progress, notes and saved code live in this browser. Keep a copy, or move it to another computer.'), h('div', { class: 'row' }, h('button', { class: 'quiet', onclick: () => download('fieldbook-progress.json', JSON.stringify(store.get(), null, 2), 'application/json') }, 'Download a backup'), h('label', { for: 'restore' }, 'Restore from a backup'), restore), backup),
    h('section', {}, h('h2', {}, 'Appearance'), h('label', { for: 'theme' }, 'Theme '), theme)));
}

// ---------- search ----------
let finder;
async function buildFinder() {
  const docs = (await Promise.all(everything.map(async (x) => (await body(x)).split(/^## /m).map((t, i) => ({ x, head: i ? t.split('\n')[0] : '', text: `${x.title} ${x.title} ${x.terms || x.gives || ''} ${t}` }))))).flat();
  return new Index([...[...terms.values()].map((t) => ({ x: { kind: 't', slug: t.slug, title: t.name, summary: t.what }, head: '', text: `${`${t.name} ${t.also.join(' ')} `.repeat(4)} ${t.what}` })), ...docs]);
}
async function openFinder() {
  const d = $('#finder'), out = h('ul'), q = h('input', { type: 'search', id: 'q', autocomplete: 'off', placeholder: 'Try “prompt injection” or “KV cache”' });
  q.addEventListener('input', () => {
    const seen = new Set(), hits = finder ? finder.search(q.value, 40).filter((r) => { const k = r.doc.x.kind + r.doc.x.slug; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 8) : [];
    out.replaceChildren(...(hits.length ? hits.map((r) => h('li', {}, h('a', { href: link(r.doc.x), onclick: () => { d.close(); if (r.doc.head) jump = r.doc.head; if (location.hash === link(r.doc.x)) route(); } }, h('b', {}, r.doc.x.title), h('small', {}, `${{ b: 'Project', s: 'Step', t: 'Term', c: 'Theory', p: 'Real-world brief' }[r.doc.x.kind]} · ${r.doc.head || r.doc.x.summary}`)))) : q.value.trim() ? [h('li', { class: 'muted' }, 'No match. Try fewer or simpler words.')] : []));
  });
  d.replaceChildren(h('form', { method: 'dialog' }, h('label', { for: 'q' }, 'Search projects, terms and theory'), h('div', { class: 'row' }, q, h('button', { class: 'quiet' }, 'Close'))), out);
  d.querySelector('form').addEventListener('submit', (e) => { if (e.submitter === d.querySelector('button') && document.activeElement !== q) return; const a = out.querySelector('a'); if (a) { e.preventDefault(); a.click(); } });
  d.showModal();
  q.focus();
  finder ??= await buildFinder();
  q.dispatchEvent(new Event('input'));
}

// ---------- tutor ----------
// Answers take the form that fits the question. With an API key a model designs them, without one the book does.
const chats = new Map();
let noKey = false;
async function lookup(q) {
  finder ??= await buildFinder();
  const seen = new Set();
  return finder.search(q, 20).filter((r) => { const k = r.doc.x.kind + r.doc.x.slug; if (seen.has(k) || r.doc.x.kind === 't') return false; seen.add(k); return true; }).slice(0, 3).map((r) => ({ kind: r.doc.x.kind, slug: r.doc.x.slug, title: r.doc.x.title, text: r.doc.head || r.doc.x.summary }));
}
const uiContext = () => ({ link: linkTerms, draw: drawing, term: (s) => terms.has(s) && termCard(terms.get(s), { plain: true }), ask: (q) => ask(q), actions: page?.live?.watch && { watch: () => { if (innerWidth <= 1180) toggleTutor(); page.live.watch(); } } });
let ask = () => {};
function toggleTutor() {
  const el = $('#tutor');
  if (!el.hidden) { el.hidden = true; document.body.classList.remove('asking'); $('#ask').focus(); return; }
  el.hidden = false;
  document.body.classList.add('asking');
  drawTutor();
  el.querySelector('textarea')?.focus({ preventScroll: true });
}
export function openTutor(q) { if ($('#tutor').hidden) toggleTutor(); if (q) ask(q); }
function drawTutor() {
  const el = $('#tutor'), at = page, key = page?.x.slug || 'general', log = chats.get(key) || [];
  chats.set(key, log);
  const list = h('div', { class: 'log', 'aria-live': 'polite' });
  const input = h('textarea', { id: 'say', rows: '2', placeholder: 'What is an embedding? Or: RAG or fine-tuning?', onkeydown: (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(input.value); } } });
  const send = h('button', { class: 'primary', onclick: () => ask(input.value) }, 'Ask');
  const context = () => { if (!at) return ''; if (!at.live) return at.text; const r = at.live.last; return `${at.text}\n\n<their_code file="${at.x.file || 'all in one file'}">\n${at.live.code}\n</their_code>\n<last_run>\n${!r ? 'not run yet' : r.ok ? (r.results || []).map((c) => `${c.ok ? 'PASS' : 'FAIL'} ${c.label} ${c.why || ''}`).join('\n') : r.text}\n</last_run>`; };
  const prompt = (q) => `I am studying AI engineering. Act as my tutor for the page below.\n\n${q || 'Ask me three questions of rising difficulty, one at a time, and correct my answers.'}\n\n<chapter title="${at?.x.title || 'General'}">\n${context()}\n</chapter>`;
  const onPage = () => at && { ...at.x, live: at.live, terms: [...new Set([...at.text.matchAll(/\[\[([a-z0-9-]+)/g)].map((m) => m[1]))], pictures: places[{ s: 'step', b: 'project' }[at.x.kind]]?.[at.x.slug], stepsOf: (t) => t.steps.map((s) => steps.find((x) => x.slug === s)).filter(Boolean) };
  const fromBook = async (q) => answer(q, { findTerms, terms, places, page: onPage() || { stepsOf: (t) => t.steps.map((s) => steps.find((x) => x.slug === s)).filter(Boolean) }, search: await (async () => { const hits = await lookup(q); return () => hits; })(), seed: log.length + new Date().getMinutes() });
  const settle = (node) => { list.scrollTop = Math.max(0, node.offsetTop - list.offsetTop - 12); };
  ask = async (q) => {
    q = q.trim();
    if (!q || send.disabled) return;
    send.disabled = true; input.value = '';
    const mine = h('div', { class: 'user' }, q), reply = { role: 'assistant', content: '', el: h('div', { class: 'assistant' }, h('p', { class: 'building' }, 'Thinking…')) };
    log.push({ role: 'user', content: q, el: mine }, reply); list.append(mine, reply.el); ideas.hidden = true; settle(mine);
    let problem = noKey ? 'setup' : '';
    if (!problem) try {
      const res = await fetch('/api/tutor', { method: 'POST', body: JSON.stringify({ messages: log.slice(0, -1).filter((m) => m.content).map(({ role, content }) => ({ role, content })), page: context(), guide: UI_GUIDE.replace('DRAWINGS', kinds.join(', ')).replace('PICTURES', [...pictures.values()].map((p) => `${p.slug} (${p.title})`).concat(Object.entries(explainers).map(([n, x]) => `${n} (${x.title})`)).join('; ')) }) });
      if (!res.ok) throw new Error(`The tutor returned ${res.status}.`);
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buf = '', live = null;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += value;
        const lines = buf.split('\n'); buf = lines.pop();
        for (const l of lines) { const o = JSON.parse(l); if (o.text) reply.content += o.text; if (o.error) problem = o.error; }
        if (reply.content) { if (!live) { live = liveReply(uiContext()); reply.el.replaceChildren(live.el); } live.update(reply.content, false); }
      }
      live?.update(reply.content, true);
    } catch (e) { problem = navigator.onLine ? 'The tutor could not be reached. Is the Fieldbook server running?' : 'offline'; }
    if (problem === 'setup') noKey = true;
    if (problem && !reply.content) {
      const parts = await fromBook(q), b = h('button', { class: 'quiet', onclick: () => copy(prompt(q), b) }, 'Copy it for another assistant');
      reply.el.replaceChildren(renderUI(parts, uiContext()), h('p', { class: 'source' }, problem === 'setup' || problem === 'offline' ? 'Put together from the book, without AI. ' : `${problem} So this is from the book. `, b));
    } else if (problem) reply.el.append(h('p', { class: 'source' }, problem));
    // The passage is added here, in the browser. The book's text is never sent to a model.
    for (const slug of findTerms(q).found.slice(0, 2)) { const quote = await termQuote(terms.get(slug), bookMap); if (quote) { reply.el.append(quoteBox(quote)); break; } }
    send.disabled = false; settle(mine);
  };
  const first = at && terms.get(onPage().terms[0]);
  const ideas = h('div', { class: 'ideas' }, h('p', {}, 'Ask in your own words. You get a comparison, a walk-through, a quiz or something to try, whichever fits.'), (at?.live ? ['I am stuck, look at my code', 'Explain this page in a picture', first && `What is ${first.name}?`, 'Quiz me on this page'] : at ? ['Explain this page in a picture', first && `What is ${first.name}?`, 'Quiz me on this page'] : ['What is an embedding?', 'What is the difference between RAG and fine-tuning?', 'How does an agent work?', 'What will this cost?', 'Quiz me']).filter(Boolean).map((t) => h('button', { class: 'chipq', onclick: () => ask(t) }, t)));
  const setup = h('details', { class: 'setup' }, h('summary', {}, 'Let a model answer'), h('p', {}, 'With a Claude API key the tutor also reads your code and builds a new interface for each question. Put ', h('code', {}, 'ANTHROPIC_API_KEY=…'), ' in a file called ', h('code', {}, '.env'), ' next to server.mjs and restart. The API is billed separately. Without it, answers come from the book.'));
  ideas.hidden = log.length > 0;
  el.replaceChildren(h('header', {}, h('div', {}, h('b', {}, 'Ask'), h('small', {}, at ? `About “${at.x.title}”` : 'Anything in the book')), h('button', { class: 'quiet', onclick: toggleTutor }, 'Close')), h('div', { class: 'talkbox' }, ideas, list),
    h('div', { class: 'compose' }, h('label', { class: 'sr', for: 'say' }, 'Your question'), h('div', { class: 'row' }, input, send), setup));
  list.append(...log.map((m) => m.el).filter(Boolean));
}

// ---------- routing ----------
let jump = null, first = true;
async function route() {
  const [, kind, slug, extra] = (location.hash || '#/').split('/');
  const x = everything.find((y) => y.kind === kind && y.slug === slug);
  page = null;
  if (kind !== 's') dock.clear();
  document.body.classList.remove('menu');
  $('#menu').setAttribute('aria-expanded', 'false');
  try {
    if (x?.kind === 's') { setTitle(x.title); const text = await body(x); page = { x, text }; page.live = await stepPage(main, x, text); }
    else if (x?.kind === 'b' && extra === 'quiz') { setTitle(`Quiz: ${x.title}`); await quizPage(main, x); }
    else if (x?.kind === 'b') { setTitle(x.title); const text = await body(x); page = { x, text }; if (extra === 'scratch') page.live = await scratchPage(main, x); else projectPage(main, x, text); }
    else if (x) await chapter(x);
    else if (kind === 'terms') { setTitle('Terms'); termsPage(main, slug); }
    else if (kind === 'theory') theory();
    else if (kind === 'roadmap') { setTitle('Roadmap'); roadmapPage(main, (head) => { jump = head; }); }
    else if (kind === 'playground') playground();
    else if (kind === 'review') await review();
    else if (kind === 'library') await library();
    else { setTitle(''); home(main); }
  } catch (e) { main.replaceChildren(h('div', { class: 'page plain' }, h('h1', {}, 'This page did not open'), h('p', {}, e.message), h('p', {}, h('a', { href: '#/' }, 'Back to the projects')))); }
  document.body.classList.toggle('at-home', x?.kind !== 's');
  drawNav(slug);
  document.querySelectorAll('.tools a').forEach((a) => (a.hash === `#/${kind}` || (kind === 'c' && a.hash === '#/theory') || (a.hash === '#/' && ['', 'b', 's', 'p', undefined].includes(kind)) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  if (!$('#tutor').hidden) drawTutor();
  const target = jump && [...main.querySelectorAll('h2')].find((n) => n.textContent.trim() === jump.replace(/[`*]/g, '').trim());
  jump = null;
  if (target) target.scrollIntoView(); else scrollTo(0, 0);
  if (!first && !dock.term) main.focus({ preventScroll: true });
  first = false;
}
addEventListener('hashchange', route);
addEventListener('progress', () => { drawDue(); drawNav(page?.x.slug); });
$('#menu').addEventListener('click', () => { const on = document.body.classList.toggle('menu'); $('#menu').setAttribute('aria-expanded', on); });
$('#search').addEventListener('click', openFinder);
$('#ask').addEventListener('click', toggleTutor);
addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (!$('#finder').open) openFinder(); }
  if (e.key === 'Escape' && document.body.classList.contains('menu')) $('#menu').click();
  else if (e.key === 'Escape' && dock.term && !$('#finder').open) dock.back();
});
drawDue();
await route();
navigator.serviceWorker?.register('/sw.js').catch(() => {});
