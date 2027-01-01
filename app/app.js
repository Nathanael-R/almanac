import { h, icon, store, download, copy, Index, bumpActivity, copyLabel } from '/util.js';
import { renderPage, editor, runner, question, grade, parseQuiz, md, safe, exportHtml, stripTermsOutsideCode } from '/render.js';
import { setup, home, projectsCatalog, stepPage, projectPage, scratchPage, termsPage, buildNav, projectView, terms, termCard, plainStep, plainGlossary, findTerms, linkTerms, richInline, drawing, chapterMedia, pictures, places, bookMap, bookIndex } from '/build.js';
import { kinds } from '/pictures.js';
import { explainers } from '/explain.js';
import { setupPractice, quizPage, practiseAhead, roadmapPage, further, deck, boxOf, masteryOf, nextDaysFor } from '/practice.js';
import { renderUI, liveReply, UI_GUIDE } from '/ui.js';
import { answer } from '/answer.js';
import { PROVIDERS, TUTOR_RULES, getByok, setByok, clearByok, streamByok } from '/byok.js';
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
const setTitle = (t) => { document.title = t ? `${t} · Almanac` : 'Almanac'; };

// ---------- the build list ----------
function drawNav(slug) { buildNav(nav, slug); }
const due = () => Object.entries(store.get().cards).filter(([, c]) => c.due <= Date.now()).map(([id]) => id);
function drawDue() {
  const n = due().length;
  for (const id of ['#due', '#mob-due']) {
    const el = $(id);
    if (!el) continue;
    el.hidden = !n;
    el.textContent = n;
  }
}

// ---------- pages ----------
// ---------- the on-demand reference panel (term definitions) ----------
const dock = {
  step: null, sys: null, term: false, stale: false,
  show(el, title) {
    const p = $('#dock'); if (!p.hidden && !p.contains(document.activeElement)) dock.from = document.activeElement; if (p.hidden) dock.from = document.activeElement;
    dock.term = true; p.hidden = false; document.body.classList.add('term-open');
    const back = h('button', { class: 'quiet', onclick: () => dock.back() }, 'Close');
    p.replaceChildren(h('div', { class: 'dock-top' }, back), el); p.scrollTop = 0; p.setAttribute('aria-label', title);
    back.focus({ preventScroll: true });
  },
  project(step) { dock.step = step; dock.clear(); },
  open() {},
  refresh() { drawNav(page?.x.slug); },
  back() { dock.clear(); dock.from?.isConnected && dock.from.focus({ preventScroll: true }); },
  clear() { dock.term = false; $('#dock').hidden = true; $('#dock').replaceChildren(); document.body.classList.remove('docked', 'term-open'); },
};
setup({ M, body: (x) => body(x), dock, openTutor: (q) => openTutor(q) });
setupPractice({ M, body: (x) => body(x) });

function theoryHubTabs(active) {
  const dueN = due().length;
  const TAB_ICONS = { chapters: 'book', terms: 'tag', review: 'repeat' };
  const tab = (id, href, label, badge) => h('a', {
    href,
    class: `hub-tab${active === id ? ' on' : ''}`,
    'aria-current': active === id ? 'page' : null,
  }, icon(TAB_ICONS[id]), label, badge);
  return h('nav', { class: 'hub-tabs', 'aria-label': 'Theory sections' },
    tab('chapters', '#/theory', `Chapters (${M.chapters.length})`),
    tab('terms', '#/terms', `Terms (${terms.size})`),
    tab('review', '#/review', 'Review', dueN > 0 && h('span', { class: 'hub-badge' }, `${dueN}`)));
}

function theory() {
  setTitle('Theory');
  const nextUnread = M.chapters.find((c) => !isRead(c.slug)) || M.chapters[0];
  const readTotal = M.chapters.filter((c) => isRead(c.slug)).length;
  let activePart = 'All', query = '';
  const sections = new Map(), pills = new Map(), cardsByPart = new Map();
  const empty = h('p', { class: 'muted', hidden: true }, 'No chapters match that search.');

  const apply = () => {
    const q = query.trim().toLowerCase();
    let shown = 0;
    for (const [k, btn] of pills) { btn.classList.toggle('on', k === activePart); btn.setAttribute('aria-pressed', String(k === activePart)); }
    for (const [k, sec] of sections) {
      const partOk = activePart === 'All' || k === activePart;
      let hit = 0;
      for (const { el, hay } of cardsByPart.get(k)) {
        const vis = partOk && (!q || hay.includes(q));
        el.hidden = !vis;
        if (vis) hit++;
      }
      sec.hidden = hit === 0;
      shown += hit;
    }
    empty.hidden = shown > 0;
  };

  const search = h('input', { type: 'search', id: 'th-find', placeholder: 'Search chapters (transformers, RAG, agents, inference…)', oninput: (e) => { query = e.target.value; apply(); } });
  const filterBar = h('div', { class: 'lvl-filter', role: 'group', 'aria-label': 'Filter chapters by part' },
    ['All', ...parts.map((p) => p.name)].map((name) => {
      const cnt = name === 'All' ? M.chapters.length : parts.find((p) => p.name === name).chapters.length;
      const btn = h('button', { type: 'button', class: `wb-tab${name === 'All' ? ' on' : ''}`, 'aria-pressed': String(name === 'All'), onclick: () => { activePart = name; apply(); } }, name, h('span', { class: 'tg-cnt' }, `${cnt}`));
      pills.set(name, btn);
      return btn;
    }));

  const continueCard = nextUnread && h('section', { class: 'bn-card th-next' },
    h('div', { class: 'th-next-copy' },
      h('span', { class: 'bn-sub' }, readTotal ? `Continue reading · ${readTotal} of ${M.chapters.length} read` : 'Start reading · Chapter 1'),
      h('h2', {}, nextUnread.title),
      h('p', { class: 'muted' }, `${nextUnread.part} · ${nextUnread.minutes} min. ${nextUnread.summary}`)),
    h('a', { class: 'primary go', href: link(nextUnread) }, readTotal ? 'Continue chapter' : 'Read chapter 1', icon('right', 'end')));

  const list = h('div', { class: 'th-parts' }, parts.map((p) => {
    const readInPart = p.chapters.filter((c) => isRead(c.slug)).length;
    const pct = Math.round((readInPart / Math.max(1, p.chapters.length)) * 100);
    const items = [];
    const grid = h('div', { class: 'th-grid' }, p.chapters.map((c) => {
      const done = isRead(c.slug);
      const num = String(M.chapters.indexOf(c) + 1).padStart(2, '0');
      const card = h('a', { href: link(c), class: `th-item${done ? ' done' : ''}` },
        h('span', { class: 'bn-av', 'aria-hidden': 'true' }, done ? icon('check', 'solo') : num),
        h('div', { class: 'th-item-body' },
          h('div', { class: 'th-item-top' },
            h('b', {}, c.title),
            h('span', { class: 'th-min' }, `${c.minutes} min`)),
          h('p', {}, c.summary)));
      items.push({ el: card, hay: `${c.title} ${c.summary} ${c.terms || ''} ${p.name}`.toLowerCase() });
      return card;
    }));
    cardsByPart.set(p.name, items);
    const sec = h('section', { class: 'bn-card th-part' },
      h('div', { class: 'th-part-head' },
        h('div', {}, h('h2', {}, p.name), h('span', { class: 'bn-meta' }, `${readInPart} of ${p.chapters.length} read`)),
        h('span', { class: 'bn-bar-track th-part-bar', 'aria-hidden': 'true' }, h('i', { style: `width:${pct}%` }))),
      grid);
    sections.set(p.name, sec);
    return sec;
  }));

  main.replaceChildren(h('div', { class: 'home hub-page' },
    h('header', { class: 'hub-head' },
      h('div', {},
        h('h1', {}, 'Theory'),
        h('p', { class: 'muted' }, 'Chapters to read, terms to look up, and review cards to help you remember them.')),
      theoryHubTabs('chapters')),
    continueCard,
    h('div', { class: 'th-controls' }, h('label', { for: 'th-find', class: 'sr' }, 'Search chapters'), search, filterBar),
    empty,
    list));
}

let page = null;
const usedIn = (slug) => {
  const list = M.steps.filter((st) => st.deep.includes(slug));
  if (!list.length) return false;
  const renderItems = (items) => items.map((st, i) => [i ? ', ' : '', h('a', { href: `#/s/${st.slug}` }, st.title)]);
  const wrap = h('p', { class: 'usedin' }, 'You use this in: ');
  if (list.length <= 4) { wrap.append(...renderItems(list).flat()); return wrap; }
  const more = h('button', { class: 'more-steps', type: 'button', onclick: () => { wrap.replaceChildren('You use this in: ', ...renderItems(list).flat()); } }, `+${list.length - 3} more lessons`);
  wrap.append(...renderItems(list.slice(0, 3)).flat(), ' ', more);
  return wrap;
};
function chapterTerms(x, text) {
  const explicit = [...text.matchAll(/\[\[([a-z][a-z0-9-]*)(?:\|[^\]]+)?\]\]/g)].map((m) => m[1]);
  const heads = [...text.matchAll(/^## (.+)$/gm)].map((m) => m[1]).join('. ');
  const found = findTerms(`${x.title}. ${x.summary}. ${x.terms || ''}. ${heads}`).found;
  return [...new Set([...explicit, ...found])].filter((slug) => terms.has(slug)).slice(0, 8);
}
async function chapterWarmup(prev, current) {
  if (!prev || prev.kind !== 'c') return null;
  let prevText = '';
  try { prevText = await body(prev); } catch { return null; }
  const qs = [...prevText.matchAll(/^```quiz\n([\s\S]*?)^```/gm)].flatMap((m) => parseQuiz(m[1]));
  if (!qs.length) return null;
  const cards = store.get().cards || {};
  const ranked = qs.map((q, idx) => ({ q, idx, id: `${prev.slug}#${idx}`, box: cards[`${prev.slug}#${idx}`]?.box ?? -1 }));
  // Pick the least-mastered question from the previous chapter so the warm-up targets what needs reinforcement.
  ranked.sort((a, b) => a.box - b.box);
  const pick = ranked[0];
  let open = false;
  const host = h('div', { class: 'warmup-body', hidden: true });
  const wrap = h('section', { class: 'warmup' });
  const openWarmup = () => {
    open = true;
    host.hidden = false;
    tryBtn.style.visibility = 'hidden'; // keeps Skip from sliding under the pointer
    const status = h('div', { class: 'warmup-done', hidden: true });
    const qEl = question(pick.q, pick.id, (ok) => {
      status.hidden = false;
      status.replaceChildren(
        h('span', { class: ok ? 'ok' : 'muted' }, ok ? 'Correct. On to the new chapter.' : 'Not quite. It is in Review for tomorrow.'),
        h('button', { class: 'quiet', type: 'button', onclick: () => { wrap.replaceWith(h('p', { class: 'warmup-pill' }, h('span', { class: 'ok' }, icon('check')), ` Warm-up from ${prev.title} complete`)); } }, 'Dismiss'));
    });
    host.replaceChildren(qEl, status);
  };
  const tryBtn = h('button', { class: 'quiet', type: 'button', onclick: openWarmup }, 'Quick warm-up (1 question)');
  const skipBtn = h('button', { class: 'quiet warmup-skip', type: 'button', 'aria-label': 'Dismiss warm-up', onclick: () => wrap.remove() }, 'Skip');
  wrap.replaceChildren(
    h('div', { class: 'warmup-top' },
      h('div', {},
        h('span', { class: 'fc-kind' }, 'Before you dive in'),
        h('p', {}, 'Refresh one key idea from ', h('a', { href: link(prev) }, prev.title), ' before starting ', h('b', {}, current.title), '.')),
      h('div', { class: 'row' }, tryBtn, skipBtn)),
    host);
  return wrap;
}
function openCheckpoint({ x, next, quizItems, chTerms, onGoNext }) {
  const dlg = h('dialog', { class: 'checkpoint', 'aria-label': `Quick check: ${x.title}`, onclick: (e) => { if (e.target === dlg) dlg.close(); } });
  const bodyEl = h('div', { class: 'cp-body' });
  const tabs = [];
  if (quizItems.length) tabs.push(['quiz', `1. Quick check (${quizItems.length})`]);
  if (chTerms.length) tabs.push(['cards', `${quizItems.length ? '2. ' : ''}Flashcards (${chTerms.length})`]);
  let active = tabs[0]?.[0] || 'cards';
  let quizIndex = 0, quizRight = 0, quizDone = false;
  let cardsDeck = null;

  const proceed = (markRead = true) => {
    if (markRead) store.save((s) => { if (!s.read[x.slug]) bumpActivity(s, 'chapters'); s.read[x.slug] = Date.now(); });
    dlg.close();
    if (onGoNext) onGoNext();
  };

  const tabBtns = new Map();
  const renderTab = (which) => {
    active = which;
    for (const [k, btn] of tabBtns) {
      btn.classList.toggle('on', k === active);
      btn.setAttribute('aria-selected', String(k === active));
    }
    if (active === 'quiz') {
      if (quizDone) {
        const missed = quizItems.length - quizRight;
        bodyEl.replaceChildren(h('div', { class: 'cp-summary' },
          h('b', {}, missed === 0 ? `All ${quizItems.length} right.` : `${quizRight} of ${quizItems.length} right.`),
          h('p', {}, missed === 0
            ? 'These questions will come back in Review after a while, so that you don’t forget them.'
            : `${missed === 1 ? 'The missed question is' : `The ${missed} missed questions are`} waiting for you in Review tomorrow, so that ${missed === 1 ? 'it sticks' : 'they stick'}.`),
          h('div', { class: 'row' },
            chTerms.length > 0 && h('button', { class: 'primary', type: 'button', onclick: () => renderTab('cards') }, `Practice ${chTerms.length} flashcards`, icon('right', 'end')),
            h('button', { class: 'quiet', type: 'button', onclick: () => { quizIndex = 0; quizRight = 0; quizDone = false; renderTab('quiz'); } }, 'Retry check'))));
        return;
      }
      const item = quizItems[quizIndex];
      const fillPct = Math.round((quizIndex / Math.max(1, quizItems.length)) * 100);
      const nextBtn = h('button', { class: 'primary', type: 'button', hidden: true, onclick: () => {
        if (quizIndex + 1 < quizItems.length) { quizIndex++; renderTab('quiz'); }
        else { quizDone = true; renderTab('quiz'); }
      } }, quizIndex + 1 < quizItems.length ? ['Next question', icon('right', 'end')] : 'See score');
      const qEl = question(item.q, item.id, (ok) => {
        if (ok) quizRight++;
        nextBtn.hidden = false;
        nextBtn.focus({ preventScroll: true });
      });
      bodyEl.replaceChildren(
        h('div', { class: 'cp-prog-row' },
          h('span', { class: 'fc-stat' }, `Question ${quizIndex + 1} of ${quizItems.length}`),
          h('div', { class: 'fc-prog', 'aria-hidden': 'true' }, h('i', { style: `width:${fillPct}%` }))),
        qEl,
        h('div', { class: 'cp-q-foot' }, nextBtn));
      return;
    }
    cardsDeck ??= deck(chTerms, { title: 'Key terms', say: 'The main terms from this chapter. Cards you miss come back in Review tomorrow.' });
    bodyEl.replaceChildren(cardsDeck);
  };

  const tabBar = tabs.length > 1 && h('div', { class: 'cp-tabs', role: 'tablist' }, tabs.map(([k, lbl]) => {
    const b = h('button', { type: 'button', role: 'tab', class: 'cp-tab', onclick: () => renderTab(k) }, lbl);
    tabBtns.set(k, b);
    return b;
  }));

  dlg.replaceChildren(...[
    h('div', { class: 'cp-head' },
      h('div', {},
        h('span', { class: 'fc-kind' }, 'Quick check'),
        h('h2', {}, x.title)),
      h('div', { class: 'row' },
        next && h('button', { class: 'quiet', type: 'button', onclick: () => proceed(false) }, `Skip to ${next.title}`, icon('right', 'end')),
        h('button', { class: 'quiet', type: 'button', onclick: () => dlg.close() }, 'Close'))),
    tabBar,
    bodyEl,
    h('div', { class: 'cp-foot' },
      h('span', { class: 'muted' }, next ? 'Ready for the next chapter whenever you are.' : 'What you find hard comes back sooner in Review.'),
      next
        ? h('button', { class: 'primary', type: 'button', onclick: () => proceed(true) }, `Continue to ${next.title}`, icon('right', 'end'))
        : h('button', { class: 'primary', type: 'button', onclick: () => proceed(true) }, 'Mark chapter done'))].filter(Boolean));

  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  renderTab(active);
  dlg.showModal();
}

async function chapter(x) {
  setTitle(x.title);
  const text = await body(x);
  page = { x, text };
  store.save((s) => { s.last = x.slug; });
  const refs = parseRefs(x.book), isProject = x.kind === 'p';
  const { el, quizItems } = renderPage(text, x.slug, { extractQuizzes: !isProject });
  const visual = !x.kind || x.kind === 'c' ? chapterMedia(x.slug) : null;
  if (visual) el.prepend(visual);
  for (const head of el.querySelectorAll('h2')) { const names = places.chapter[`${x.slug}#${head.textContent.trim()}`]; if (names) (head.nextElementSibling || head).after(...names.map((n) => drawing(n))); }
  const i = all.findIndex((y) => y.slug === x.slug), prev = all[i - 1], next = all[i + 1];
  const warmup = !isProject ? await chapterWarmup(prev, x) : null;
  if (page.x !== x) return;
  const chTerms = !isProject ? chapterTerms(x, text) : [];
  const hasCheckpoint = !isProject && (quizItems.length > 0 || chTerms.length > 0);
  let checkpointShown = false;
  const launchCheckpoint = (goNext = false) => {
    checkpointShown = true;
    openCheckpoint({ x, next: goNext ? next : null, quizItems, chTerms, onGoNext: goNext && next ? () => { location.hash = link(next); } : null });
  };
  const done = h('button', { class: 'primary', onclick: () => { store.save((s) => { if (s.read[x.slug]) delete s.read[x.slug]; else { s.read[x.slug] = Date.now(); bumpActivity(s, 'chapters'); } }); label(); } });
  const label = () => { done.textContent = isRead(x.slug) ? 'Done. Mark as not done' : isProject ? 'Mark project as finished' : 'Mark chapter as done'; };
  label();
  const note = h('textarea', { id: 'note', rows: '5', placeholder: 'What would you tell yourself in six months?', oninput: () => store.save((s) => { s.notes[x.slug] = note.value; }) });
  note.value = store.get().notes[x.slug] || '';

  if (isProject) for (const head of el.querySelectorAll('h2')) {
    const m = head.textContent.match(/^Stage (\d+)/);
    if (!m) continue;
    const key = `${x.slug}#${m[1]}`, box = h('input', { type: 'checkbox', checked: Boolean(store.get().stages[key]), onchange: () => store.save((s) => { s.stages[key] = box.checked; if (box.checked) bumpActivity(s, 'lessons'); }) });
    head.after(h('label', { class: 'tick stage' }, box, `I have finished stage ${m[1]}`));
  }
  const heads = [...el.querySelectorAll('h2')];
  const cpHint = [quizItems.length && `${quizItems.length} quiz question${quizItems.length === 1 ? '' : 's'}`, chTerms.length && `${chTerms.length} flashcard${chTerms.length === 1 ? '' : 's'}`].filter(Boolean).join(' · ');
  const nextLink = next && h('a', { href: link(next), onclick: (e) => {
    if (hasCheckpoint && !checkpointShown && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
      e.preventDefault();
      launchCheckpoint(true);
    }
  } }, h('small', {}, next.kind !== x.kind ? 'Next · Real-world brief' : hasCheckpoint ? 'Next · Quick check & flashcards' : 'Next'), next.title);
  main.replaceChildren(h('article', { class: 'page' },
    h('header', {}, h('p', { class: 'where' }, isProject ? `Real-world brief · ${x.level} · ${x.time}` : `${x.part} · ${x.minutes} min`), h('h1', {}, x.title), h('p', { class: 'lede' }, x.summary), !isProject && usedIn(x.slug),
      isProject && x.needs && h('p', { class: 'needs' }, 'Theory behind it: ', x.needs.split(',').map((s) => M.chapters.find((c) => c.slug === s.trim())).filter(Boolean).map((c, n) => [n ? ', ' : '', h('a', { href: link(c) }, c.title)])),
      refs.length > 0 && h('p', { class: 'needs' }, 'Read alongside: ', h('cite', {}, 'AI Engineering'), ' by Chip Huyen, ', refs.map((r) => `chapter ${r.ch}, pages ${r.from}${r.to === r.from ? '' : `–${r.to}`}`).join('; '))),
    h('div', { class: 'cols-page' }, h('div', {}, warmup, el, !isProject && further((l) => l.kind === 'chapter' && l.slug === x.slug),
      h('section', { class: 'finish' },
        hasCheckpoint && h('div', { class: 'cp-banner' },
          h('div', {}, h('b', {}, 'Quick check'), h('p', { class: 'muted' }, `${cpHint}. It opens when you click Next, or whenever you like.`)),
          h('button', { class: 'quiet', type: 'button', onclick: () => launchCheckpoint(Boolean(next)) }, 'Practice checkpoint')),
        h('label', { for: 'note' }, 'Your notes on this chapter'), note, h('div', { class: 'row' }, done,
        h('button', { class: 'quiet', onclick: () => download(`${x.slug}.html`, exportHtml([{ ...x, body: text }], x.title), 'text/html') }, icon('download'), 'Download as web page'),
        h('button', { class: 'quiet', onclick: () => download(`${x.slug}.md`, `# ${x.title}\n\n${x.summary}\n${stripTermsOutsideCode(text)}${note.value ? `\n## My notes\n\n${note.value}\n` : ''}`, 'text/markdown') }, 'Markdown'),
        h('button', { class: 'quiet', onclick: () => print() }, icon('print'), 'Print or save as PDF'))),
      h('nav', { class: 'turn', 'aria-label': 'Previous and next' }, prev ? h('a', { href: link(prev) }, h('small', {}, prev.kind !== x.kind ? 'Previous · Theory' : 'Previous'), prev.title) : h('span'), nextLink)),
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
  try { from = JSON.parse(localStorage.getItem('almanac-pad')); } catch { /* start fresh */ }
  let lang = from?.lang === 'js' ? 'javascript' : from?.lang || 'python';
  const first = { python: '# Ctrl+Enter runs this. numpy and pandas also work the first time you are online.\nprompt = "Summarise this ticket: {ticket}"\nprint(prompt.format(ticket="The export button does nothing"))\n', javascript: '// Ctrl+Enter runs this. await works at the top level.\nconst reply = await Promise.resolve("streamed text");\nconsole.log(reply.split(" "));\n' };
  const host = h('div', { class: 'snippet pad-big' });
  let ed;
  const list = h('ul', { class: 'saved' });
  const mount = (code) => {
    ed = editor(code, lang, 'Playground');
    const r = runner(() => ed.value, { lang, onErrorLine: (n) => ed.setErrorLine(n) });
    ed.area.addEventListener('input', () => { try { localStorage.setItem('almanac-pad', JSON.stringify({ code: ed.value, lang, from: from?.from })); } catch { /* quota or private mode */ } });
    const name = h('input', { type: 'text', id: 'name', placeholder: 'Name this snippet' });
    host.replaceChildren(h('figcaption', {}, h('span', {}, h('label', { for: 'lang' }, 'Language '), h('select', { id: 'lang', onchange: (e) => { lang = e.target.value; mount(first[lang]); } }, [['python', 'Python'], ['javascript', 'JavaScript']].map(([v, t]) => h('option', { value: v, selected: v === lang }, t))))),
      ed.el, h('div', { class: 'row pad' }, r.btn, r.status, h('span', { class: 'grow' }), h('label', { for: 'name', class: 'sr' }, 'Snippet name'), name,
        h('button', { class: 'quiet', onclick: () => { store.save((s) => { s.snippets.unshift({ name: name.value.trim() || `Snippet ${s.snippets.length + 1}`, code: ed.value, lang, at: Date.now() }); }); name.value = ''; saved(); } }, 'Save'),
        h('button', { class: 'quiet', onclick: () => download(`snippet.${lang === 'python' ? 'py' : 'js'}`, ed.value) }, icon('download'), 'Download')), r.out);
  };
  const saved = () => list.replaceChildren(...(store.get().snippets.length ? store.get().snippets.map((s) => h('li', {}, h('button', { class: 'quiet', onclick: () => { lang = s.lang; mount(s.code); scrollTo(0, 0); } }, s.name), h('small', {}, s.lang === 'python' ? 'Python' : 'JavaScript'), h('button', { class: 'quiet', 'aria-label': `Delete ${s.name}`, onclick: () => { store.save((st) => { st.snippets = st.snippets.filter((y) => y.at !== s.at); }); saved(); } }, icon('trash'), 'Delete'))) : [h('li', { class: 'muted' }, 'No saved snippets yet. Name a piece of code above and click Save to keep it handy.')]));
  mount(from?.code || first[lang]);
  saved();
  main.replaceChildren(h('div', { class: 'home hub-page' },
    h('header', { class: 'hub-head' },
      h('div', {},
        h('h1', {}, 'Projects'),
        h('p', { class: 'muted' }, 'Try out your own ideas in Python or JavaScript. Nothing you write here leaves your computer.')),
      h('nav', { class: 'hub-tabs', 'aria-label': 'Projects sections' },
        h('a', { href: '#/projects', class: 'hub-tab' }, icon('folder'), `Catalog (${M.builds.length})`),
        h('a', { href: '#/playground', class: 'hub-tab on', 'aria-current': 'page' }, icon('terminal'), 'Playground'))),
    h('div', { class: 'bn-card pad-card' }, host),
    h('section', { class: 'bn-card' }, h('h2', {}, 'Saved snippets'), list)));
}

async function review() {
  setTitle('Review');
  const box = h('div', { class: 'review-stage' }), total = due().length;
  let done = 0;
  main.replaceChildren(h('div', { class: 'home hub-page' },
    h('header', { class: 'hub-head' },
      h('div', {},
        h('h1', {}, 'Theory'),
        h('p', { class: 'muted' }, 'Words and questions you have seen before come back here, just before you would forget them.')),
      theoryHubTabs('review')),
    box,
    practiseAhead()));
  const step = async () => {
    const rem = due(), id = rem[0];
    if (!id) {
      const cards = Object.values(store.get().cards || {});
      const soon = Math.min(...cards.map((c) => c.due));
      box.replaceChildren(h('section', { class: 'review-empty' },
        h('b', {}, done ? `Done. ${done} card${done === 1 ? '' : 's'} reviewed.` : cards.length ? 'You are all caught up.' : 'There is nothing to review yet.'),
        h('p', {}, Number.isFinite(soon)
          ? `You have ${cards.length} card${cards.length === 1 ? '' : 's'}. The next one comes back on ${new Date(soon).toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long' })}.`
          : 'Click an underlined word in a lesson, or try the cards below. The word will come back here later, so that you remember it.'),
        h('div', { class: 'row' }, h('a', { class: 'quiet', href: '#/projects' }, 'Browse projects'), h('a', { class: 'quiet', href: '#/terms' }, 'Browse all terms'))));
      return;
    }
    const bar = h('div', { class: 'review-bar' },
      h('span', { class: 'fc-stat' }, `${done} reviewed · ${rem.length} due now`),
      h('div', { class: 'fc-prog', 'aria-hidden': 'true' }, h('i', { style: `width:${Math.round((done / Math.max(1, done + rem.length)) * 100)}%` })));
    if (id.startsWith('term:')) {
      const slug = id.slice(5), t = terms.get(slug);
      if (!t) { store.save((s) => { delete s.cards[id]; }); return step(); }
      const b = boxOf(slug), m = masteryOf(b), nextD = nextDaysFor(b);
      const answer = (right) => { grade(id, right); done++; step(); };
      const reveal = () => {
        const againBtn = h('button', { class: 'quiet fc-again', type: 'button', onclick: () => answer(false) }, 'Show me again tomorrow', h('kbd', {}, '1'));
        const yesBtn = h('button', { class: 'primary fc-got', type: 'button', onclick: () => answer(true) }, `I knew it · again in ${nextD} day${nextD === 1 ? '' : 's'}`, h('kbd', {}, '2'));
        const back = h('div', { class: 'fc-card back' },
          h('div', { class: 'fc-top' },
            h('div', { class: 'fc-title-row' }, h('strong', {}, t.name), h('span', { class: `fc-badge ${m.cls}` }, m.text)),
            h('button', { class: 'quiet fc-inspect', type: 'button', 'data-term': t.slug }, 'Full term card')),
          h('p', { class: 'fc-def', html: richInline(t.what) }),
          t.use && h('p', { class: 'fc-use', html: `<b>What it is good for:</b> ${richInline(t.use)}` }),
          t.prod && h('p', { class: 'fc-prod', html: `<b>A tip for work:</b> ${richInline(t.prod)}` }),
          t.heard && h('div', { class: 'fc-heard' },
            h('p', { class: 'fc-heard-q' }, `“${t.heard}”`),
            t.means && h('p', { html: `<b>Meaning:</b> ${richInline(t.means)}` })),
          h('div', { class: 'fc-rate' }, againBtn, yesBtn));
        box.replaceChildren(bar, back);
        const onKey = (e) => {
          if (!back.isConnected) { document.removeEventListener('keydown', onKey); return; }
          if (e.target.closest('input, textarea, select')) return;
          if (e.key === '1' || e.key === 'ArrowLeft') { e.preventDefault(); document.removeEventListener('keydown', onKey); againBtn.click(); }
          else if (e.key === '2' || e.key === 'ArrowRight') { e.preventDefault(); document.removeEventListener('keydown', onKey); yesBtn.click(); }
        };
        document.addEventListener('keydown', onKey);
        yesBtn.focus({ preventScroll: true });
      };
      const front = h('button', { type: 'button', class: `fc-card front${rem.length > 1 ? ' stack-1' : ''}`, onclick: reveal },
        h('div', { class: 'fc-top' },
          h('span', { class: 'fc-kind' }, t.heard ? 'What does this mean?' : 'Do you remember?'),
          h('span', { class: `fc-badge ${m.cls}` }, m.text)),
        h('div', { class: 'fc-body' },
          t.heard ? h('p', { class: 'fc-quote' }, `“${t.heard}”`) : h('strong', { class: 'fc-term' }, t.name),
          h('span', { class: 'fc-prompt' }, t.heard ? 'A colleague says this to you. What do they mean? Think about it, and then click or press Space to see.' : 'Explain it in your own words. Then click or press Space to see.')),
        h('div', { class: 'fc-foot' },
          h('span', { class: 'muted' }, 'This card comes back later'),
          h('span', { class: 'fc-flip-cta' }, 'Reveal answer')));
      box.replaceChildren(bar, front);
      front.focus({ preventScroll: true });
      return;
    }
    const [slug, n] = id.split('#'), x = all.find((y) => y.slug === slug);
    const q = x && [...(await body(x)).matchAll(/^```quiz\n([\s\S]*?)^```/gm)].flatMap((m) => parseQuiz(m[1]))[n];
    if (!q) { store.save((s) => { delete s.cards[id]; }); return step(); }
    const go = h('button', { class: 'primary', hidden: true, onclick: () => { done++; step(); } }, 'Next card');
    box.replaceChildren(bar, h('section', { class: 'fc-card back review-quiz' },
      h('div', { class: 'fc-top' },
        h('span', { class: 'fc-kind' }, 'Concept check'),
        h('a', { class: 'quiet', href: link(x) }, `From ${x.title}`)),
      question(q, id, () => { go.hidden = false; go.focus({ preventScroll: true }); }),
      h('div', { class: 'row' }, go)));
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
  const off = h('p', { class: 'muted off-stat', role: 'status' }, 'Checking what is saved…');
  // The newest copy. While the app updates itself, there can be two for a moment.
  const cacheName = async () => (await caches.keys()).filter((k) => /^(?:almanac|fieldbook)-\d+$/.test(k)).sort((a, b) => parseInt(b.split('-')[1], 10) - parseInt(a.split('-')[1], 10))[0];
  const cached = async () => { const name = 'caches' in window && await cacheName(), c = name && await caches.open(name); return c ? { text: Boolean(await c.match(M.chapters.at(-1).url)), python: Boolean(await c.match('/vendor/pyodide/pyodide.asm.wasm')) } : {}; };
  // Some browsers, such as the one built into other programs, do not allow an offline copy. Then say so.
  const allowed = async () => { try { await navigator.serviceWorker.register('/sw.js'); return true; } catch { return false; } };
  const describe = async () => {
    if (navigator.onLine !== false && !navigator.serviceWorker?.controller && !(await allowed())) { saveAll.disabled = true; off.textContent = 'This browser can’t keep an offline copy. Open Almanac in Chrome, Edge, Firefox or Safari for that.'; return; }
    const c = await cached(); off.textContent = c.text && c.python ? 'Everything is saved in this browser, including Python. The book opens even when the server is stopped.' : c.text ? 'All text and pictures are saved in this browser. Python is not saved yet.' : 'Not saved yet. That can take a minute after your first visit.';
  };
  const saveAll = h('button', { class: 'primary', onclick: async () => {
    saveAll.disabled = true; off.textContent = 'Saving about 20 MB…';
    try {
      await navigator.serviceWorker.ready;
      const c = await caches.open(await cacheName());
      await c.addAll(['/api/manifest', '/api/project', ...everything.map((x) => x.url), ...M.pictures, ...['pyodide.mjs', 'pyodide.asm.mjs', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json'].map((f) => `/vendor/pyodide/${f}`), '/vendor/pdfjs/pdf.min.mjs', '/vendor/pdfjs/pdf.worker.min.mjs', '/vendor/font-text/atkinson-hyperlegible-next-latin-wght-italic.woff2']);
      const { version } = await import('/vendor/pyodide/pyodide.mjs');
      const lock = await (await fetch('/vendor/pyodide/pyodide-lock.json')).json();
      await c.add(`https://cdn.jsdelivr.net/pyodide/v${version}/full/${lock.packages.numpy.file_name}`).catch(() => {});  // needs the internet once
      await describe();
    } catch (e) { off.textContent = `Saving stopped: ${e.message}`; }
    saveAll.disabled = false;
  } }, 'Save everything for offline');
  describe();
  const getAll = async (list) => Promise.all(list.map(async (x) => ({ ...x, body: x.kind === 't' ? plainGlossary() : x.kind === 's' || x.kind === 'b' ? plainStep(await body(x)) : await body(x) })));
  const build = [...builds.flatMap((b) => [b, ...steps.filter((s) => s.project === b.slug)]), { kind: 't', slug: 'terms', title: 'Terms', summary: 'What people at work mean when they say it.' }];
  const which = h('select', { id: 'which' }, h('option', { value: 'build' }, 'All projects and terms'), h('option', { value: '*' }, 'Everything'), builds.map((b) => h('option', { value: `b:${b.slug}` }, `Project: ${b.title}`)), parts.map((p) => h('option', { value: p.name }, `Theory: ${p.name}`)), h('option', { value: 'projects' }, 'Real-world briefs'));
  const restore = h('input', { type: 'file', id: 'restore', accept: '.json', onchange: async () => {
    const f = restore.files[0];
    if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      if (!d || typeof d !== 'object' || Array.isArray(d) || !d.read || typeof d.read !== 'object' || Array.isArray(d.read)) throw 0;
      store.replace(d); backup.textContent = 'Progress restored.';
    } catch { backup.textContent = 'That file is not an Almanac backup.'; }
    restore.value = '';
  } });
  const backup = h('p', { class: 'muted', role: 'status' });
  const kept = h('p', { class: 'muted' });
  navigator.storage?.persisted?.().then((yes) => { kept.textContent = yes ? 'This browser has agreed not to clear your progress by itself.' : 'This browser may clear your progress if the device runs low on space, or if you don’t visit for a while. Download a backup now and then.'; }).catch(() => {});
  const theme = h('select', { id: 'theme', onchange: () => applyTheme(theme.value) }, [['', 'Match my computer'], ['light', 'Light'], ['dark', 'Dark']].map(([v, t]) => h('option', { value: v, selected: v === (store.get().theme || '') }, t)));
  main.replaceChildren(h('div', { class: 'page plain library' }, h('header', {}, h('h1', {}, 'Library'), h('p', { class: 'lede' }, 'Add your own books, save everything for when you have no internet, and keep a copy of your progress.')),
    h('section', {}, h('h2', {}, icon('library'), 'Your reference books'), h('p', {}, 'Add a book as a PDF, EPUB or text file. Almanac will then show you passages from it that fit what you are reading. Your book stays on your computer. Nothing is uploaded.'), shelf, h('label', { for: 'file' }, 'Add a PDF, EPUB, or text file'), input, status),
    index,
    h('section', {}, h('h2', {}, icon('bookmark'), 'Saved passages'), store.get().pins.length ? store.get().pins.map(quoteBox) : h('p', { class: 'muted' }, 'No passages saved yet. Click Save on any book quote to collect it here.')),
    h('section', {}, h('h2', {}, icon('offline'), 'Offline access'), off, saveAll),
    h('section', {}, h('h2', {}, icon('file'), 'Save it as one file'), h('p', {}, 'Download everything as one file that you can read anywhere, even on a plane. You can’t run code in it, but you can read it all.'), h('div', { class: 'row' }, h('label', { for: 'which' }, 'Include'), which, h('button', { class: 'quiet', onclick: async () => { const v = which.value, list = v === '*' ? [...build, ...all] : v === 'build' ? build : v === 'projects' ? M.projects : v.startsWith('b:') ? [...builds, ...steps].filter((x) => `b:${x.project || x.slug}` === v) : M.chapters.filter((c) => c.part === v); download('almanac.html', exportHtml(await getAll(list), v === '*' ? 'Almanac' : v === 'build' ? 'Almanac projects' : v === 'projects' ? 'Real-world briefs' : v.startsWith('b:') ? builds.find((b) => `b:${b.slug}` === v).title : v), 'text/html'); } }, 'Download HTML'))),
    h('section', {}, h('h2', {}, icon('archive'), 'Back up your progress'), h('p', {}, 'Your finished lessons, notes and cards are only in this browser. Download a copy to keep them safe, or to take them to another phone or computer.'), kept, h('div', { class: 'row' }, h('button', { class: 'quiet', onclick: downloadBackup }, icon('download'), 'Download backup'), h('label', { for: 'restore' }, 'Restore from backup'), restore), backup),
    h('section', {}, h('h2', {}, icon('theme'), 'Appearance'), h('label', { for: 'theme' }, 'Theme '), theme)));
}

// ---------- search ----------
let finder;
async function buildFinder() {
  const docs = (await Promise.all(everything.map(async (x) => (await body(x)).split(/^## /m).map((t, i) => ({ x, head: i ? t.split('\n')[0] : '', text: `${x.title} ${x.title} ${x.terms || x.gives || ''} ${t}` }))))).flat();
  return new Index([...[...terms.values()].map((t) => ({ x: { kind: 't', slug: t.slug, title: t.name, summary: t.what }, head: '', text: `${`${t.name} ${t.also.join(' ')} `.repeat(4)} ${t.what}` })), ...docs]);
}
async function openFinder() {
  const d = $('#finder'), out = h('ul'), q = h('input', { type: 'search', id: 'q', autocomplete: 'off', placeholder: 'Try "prompt injection" or "KV cache"' });
  q.addEventListener('input', () => {
    const seen = new Set(), hits = finder ? finder.search(q.value, 40).filter((r) => { const k = r.doc.x.kind + r.doc.x.slug; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 8) : [];
    out.replaceChildren(...(hits.length ? hits.map((r) => h('li', {}, h('a', { href: link(r.doc.x), onclick: () => { d.close(); if (r.doc.head) jump = r.doc.head; if (location.hash === link(r.doc.x)) route(); } }, icon({ b: 'folder', s: 'code', t: 'tag', c: 'book', p: 'file' }[r.doc.x.kind]), h('b', {}, r.doc.x.title), h('small', {}, `${{ b: 'Project', s: 'Step', t: 'Term', c: 'Theory', p: 'Real-world brief' }[r.doc.x.kind]} · ${r.doc.head || r.doc.x.summary}`)))) : q.value.trim() ? [h('li', { class: 'muted' }, 'No matches found. Try a shorter keyword like "cache", "eval", or "chunk".')] : []));
  });
  d.replaceChildren(h('form', { method: 'dialog' }, h('label', { for: 'q' }, 'Search projects, terms and theory'), h('div', { class: 'row' }, q, h('button', { class: 'quiet' }, 'Close'))), out);
  d.querySelector('form').addEventListener('submit', (e) => { if (e.submitter === d.querySelector('button') && document.activeElement !== q) return; const a = out.querySelector('a'); if (a) { e.preventDefault(); a.click(); } });
  d.showModal();
  q.focus();
  finder ??= await buildFinder();
  q.dispatchEvent(new Event('input'));
}

// ---------- tutor ----------
// Answers take the form that fits the question. With a BYOK or local API key a model designs them; without one Almanac answers locally.
const chats = new Map();
const geminiTurns = new Map();
const isLocalHost = ['localhost', '127.0.0.1'].includes(location.hostname);
let noServerKey = !isLocalHost;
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
  const settle = (node) => requestAnimationFrame(() => { if (!node.isConnected) return; list.scrollTo({ top: Math.max(0, node.offsetTop - 12), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); });
  const guideText = () => UI_GUIDE.replace('DRAWINGS', kinds.join(', ')).replace('PICTURES', [...pictures.values()].map((p) => `${p.slug} (${p.title})`).concat(Object.entries(explainers).map(([n, x]) => `${n} (${x.title})`)).join('; '));

  // BYOK settings panel (saved in its own localStorage slot, never exported in progress JSON)
  const saved = getByok();
  const sumLabel = h('span', { class: 'byok-sum' });
  const provSel = h('select', { id: 'byok-prov', 'aria-label': 'AI provider' }, Object.values(PROVIDERS).map((p) => h('option', { value: p.id, selected: (saved?.provider || 'gemini') === p.id }, p.name)));
  const keyIn = h('input', { id: 'byok-key', type: 'password', autocomplete: 'off', spellcheck: 'false', placeholder: PROVIDERS[provSel.value].placeholder, value: saved?.apiKey || '' });
  const modelIn = h('input', { id: 'byok-model', type: 'text', autocomplete: 'off', spellcheck: 'false', value: saved?.model || PROVIDERS[provSel.value].defaultModel });
  const keyLink = h('a', { class: 'byok-link', href: PROVIDERS[provSel.value].keyUrl, target: '_blank', rel: 'noopener noreferrer' }, 'Get key');
  const modelHint = h('small', { class: 'muted' }, PROVIDERS[provSel.value].modelsHint);
  const byokStatus = h('small', { class: 'muted', role: 'status' });
  const revealBtn = h('button', { type: 'button', class: 'quiet', onclick: () => { const show = keyIn.type === 'password'; keyIn.type = show ? 'text' : 'password'; revealBtn.textContent = show ? 'Hide' : 'Show'; } }, 'Show');
  const clearBtn = h('button', { type: 'button', class: 'quiet', hidden: !saved, onclick: () => {
    clearByok(); geminiTurns.clear(); keyIn.value = ''; byokStatus.textContent = 'Key removed from this browser.'; refreshByokUi();
  } }, 'Clear key');

  const refreshByokUi = () => {
    const cur = getByok();
    const p = PROVIDERS[provSel.value];
    keyIn.placeholder = p.placeholder;
    keyLink.href = p.keyUrl;
    modelHint.textContent = p.modelsHint;
    clearBtn.hidden = !cur;
    sumLabel.replaceChildren(...(cur
      ? [h('i', { class: 'byok-dot', 'aria-hidden': 'true' }), `Connected: ${PROVIDERS[cur.provider].name} (${cur.model})`]
      : ['Bring your own AI key (optional)']));
  };
  provSel.addEventListener('change', () => {
    const p = PROVIDERS[provSel.value];
    const cur = getByok();
    modelIn.value = cur?.provider === p.id ? cur.model : p.defaultModel;
    if (cur?.provider !== p.id) keyIn.value = '';
    byokStatus.textContent = '';
    refreshByokUi();
  });
  const saveBtn = h('button', { type: 'button', class: 'primary', onclick: () => {
    const cfg = setByok({ provider: provSel.value, apiKey: keyIn.value, model: modelIn.value });
    geminiTurns.clear();
    byokStatus.textContent = cfg ? `Saved ${PROVIDERS[cfg.provider].name} key locally.` : 'Enter an API key first.';
    refreshByokUi();
    if (cfg) setup.open = false;
  } }, 'Save key');
  const setup = h('details', { class: 'setup byok-box' },
    h('summary', {}, sumLabel),
    h('div', { class: 'byok-form' },
      h('div', { class: 'byok-grid' },
        h('label', {}, 'Provider', provSel),
        h('label', {}, 'Model', modelIn)),
      modelHint,
      h('label', { class: 'byok-key-lbl' },
        h('span', { class: 'byok-row-top' }, 'API key ', keyLink),
        h('div', { class: 'row' }, keyIn, revealBtn)),
      h('div', { class: 'row' }, saveBtn, clearBtn, byokStatus),
      h('p', { class: 'muted byok-note' }, 'Your key stays in this browser, and isn’t in the copy of your progress. Your questions go straight to your provider. Without a key, you get answers from this book.')));
  refreshByokUi();

  ask = async (q) => {
    q = q.trim();
    if (!q || send.disabled) return;
    send.disabled = true; input.value = '';
    const mine = h('div', { class: 'user' }, q), reply = { role: 'assistant', content: '', el: h('div', { class: 'assistant' }, h('p', { class: 'building' }, 'Thinking…')) };
    log.push({ role: 'user', content: q, el: mine }, reply); list.append(mine, reply.el); ideas.hidden = true; settle(mine);
    const byok = getByok();
    const history = [];
    for (const m of log.slice(0, -1)) {
      if (!m.content) continue;
      if (history.at(-1)?.role === m.role) history[history.length - 1] = { role: m.role, content: `${history.at(-1).content}\n\n${m.content}` };
      else history.push({ role: m.role, content: m.content });
    }
    let problem = (!byok && noServerKey) ? 'setup' : '';
    let usedProvider = '';
    if (!problem) {
      let live = null;
      const appendDelta = (chunk) => {
        reply.content += chunk;
        if (!live) { live = liveReply(uiContext()); reply.el.replaceChildren(live.el); }
        live.update(reply.content, false);
      };
      try {
        if (byok) {
          usedProvider = `${PROVIDERS[byok.provider].name} · ${byok.model}`;
          const system = `${TUTOR_RULES}\n\n${guideText()}\n\n<page>\n${context()}\n</page>`;
          await streamByok({
            config: byok,
            system,
            messages: history,
            prevId: byok.provider === 'gemini' ? geminiTurns.get(key) : undefined,
            onDelta: appendDelta,
            onInteractionId: (id) => { if (byok.provider === 'gemini') geminiTurns.set(key, id); },
          });
          if (reply.content && !live) { live = liveReply(uiContext()); reply.el.replaceChildren(live.el); }
          live?.update(reply.content, true);
        } else {
          const res = await fetch('/api/tutor', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages: history, page: context(), guide: guideText() }) });
          if (!res.ok) throw new Error(`The tutor returned ${res.status}.`);
          const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
          let buf = '';
          const consume = (l) => {
            if (!l.trim()) return;
            let o; try { o = JSON.parse(l); } catch { return; }
            if (o.text) appendDelta(o.text);
            if (o.error) problem = o.error;
          };
          for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            buf += value;
            const lines = buf.split('\n'); buf = lines.pop();
            for (const l of lines) consume(l);
          }
          consume(buf);
          if (reply.content && !live) { live = liveReply(uiContext()); reply.el.replaceChildren(live.el); }
          live?.update(reply.content, true);
        }
      } catch (e) {
        problem = !navigator.onLine ? 'offline' : (byok ? (e?.message || 'Could not reach your AI provider.') : 'setup');
      }
    }
    if (!byok && problem === 'setup') noServerKey = true;
    if (problem && !reply.content) {
      const parts = await fromBook(q), b = h('button', { class: 'quiet', onclick: () => copy(prompt(q), b) }, copyLabel('Copy prompt for another assistant'));
      reply.el.replaceChildren(renderUI(parts, uiContext()), h('p', { class: 'source' }, problem === 'setup' || problem === 'offline' ? 'This answer comes from the book. If you want to talk to an AI, add your own key below. ' : `${problem} Here is an answer from the book instead. `, b));
    } else if (problem) {
      reply.el.append(h('p', { class: 'source' }, problem));
    } else if (usedProvider && reply.content) {
      reply.el.append(h('p', { class: 'source' }, `Answer from ${usedProvider}`));
    }
    // The passage is added here, in the browser. The book's text is never sent to a model.
    for (const slug of findTerms(q).found.slice(0, 2)) { const quote = await termQuote(terms.get(slug), bookMap); if (quote) { reply.el.append(quoteBox(quote)); break; } }
    send.disabled = false; settle(mine);
  };
  const first = at && terms.get(onPage().terms[0]);
  const ideas = h('div', { class: 'ideas' }, h('p', {}, 'Ask whatever you like, in your own words. You may get an explanation, a picture, a short quiz or a hint for your code.'), (at?.live ? ['I am stuck. Can you look at my code?', 'Explain this page visually', first && `What is ${first.name}?`, 'Quiz me on this page'] : at ? ['Explain this page visually', first && `What is ${first.name}?`, 'Quiz me on this page'] : ['What is an embedding?', 'What is the difference between RAG and fine-tuning?', 'How does an agent work?', 'How do I estimate LLM costs?', 'Quiz me']).filter(Boolean).map((t) => h('button', { class: 'chipq', onclick: () => ask(t) }, t)));
  ideas.hidden = log.length > 0;
  el.replaceChildren(h('header', {}, h('div', {}, h('b', {}, 'Ask'), h('small', {}, at ? `About “${at.x.title}”` : 'Ask about anything in this book')), h('button', { class: 'quiet', onclick: toggleTutor }, 'Close')), h('div', { class: 'talkbox' }, ideas, list),
    h('div', { class: 'compose' }, h('label', { class: 'sr', for: 'say' }, 'Your question'), h('div', { class: 'row' }, input, send), setup));
  list.append(...log.map((m) => m.el).filter(Boolean));
}

// ---------- your place on a page ----------
// Phones close pages in the background without warning, so the place is saved while you read, not when you leave.
const keepsSpot = (hash) => /^#\/[scp]\//.test(hash);
const pageDone = (x) => Boolean(x && (x.kind === 's' ? store.get().built[x.slug] : store.get().read[x.slug]));
const wide = matchMedia('(min-width: 1024px)');
const blocksOf = () => {
  const root = page?.x.kind === 's' ? main.querySelector('.wb-left > .wb-pane') : main;
  return root ? [...root.querySelectorAll('h1,h2,h3,p,li,pre,tr,figure')].filter((n) => n.offsetParent) : [];
};
const words40 = (n) => n.textContent.trim().slice(0, 40);
// The line that counts as the top of the reading area, below the bars that stay on screen.
const topLine = () => {
  const bars = [document.querySelector('.bar'), main.querySelector(wide.matches ? '.wb-tabs' : '.wb-mob-bar')];
  return Math.max(0, ...bars.filter((n) => n?.offsetParent !== null).map((n) => n?.getBoundingClientRect().bottom || 0).filter((y) => y < innerHeight / 2));
};
const scroller = () => (page?.x.kind === 's' && wide.matches ? main.querySelector('.wb-left') : null);
let spotHash = '', spotTimer = 0, settling = false;
function keepSpot() {
  clearTimeout(spotTimer); spotTimer = 0;
  if (!spotHash || settling || location.hash !== spotHash) return;
  const el = scroller(), line = topLine(), list = blocksOf();
  if (!list.length) return; // the code side is showing
  if ((el ? el.scrollTop : scrollY) < 40) { if (store.get().spots[spotHash]?.text) store.keepSpot(spotHash, { i: 0, text: '', dy: 0 }); return; }
  const i = list.findIndex((n) => n.getBoundingClientRect().bottom > line + 1);
  if (i >= 0) store.keepSpot(spotHash, { i, text: words40(list[i]), dy: Math.round(list[i].getBoundingClientRect().top - line) });
}
function goToSpot() {
  const spot = store.get().spots[spotHash];
  if (!spot?.text) return false;
  const list = blocksOf();
  // The same paragraph, even if something was added above it since.
  const n = list.map((el, i) => [el, Math.abs(i - spot.i)]).filter(([el]) => words40(el) === spot.text).sort((a, b) => a[1] - b[1])[0]?.[0];
  if (!n) return false;
  const el = scroller();
  // Twice, because the bar on top moves until it sticks, and that changes where the reading area starts.
  for (let k = 0; k < 2; k++) { const by = n.getBoundingClientRect().top - topLine() - spot.dy; if (el) el.scrollTop += by; else scrollBy(0, by); }
  return true;
}
// Fonts and pictures that arrive late move the text. Stay on the place until they are in, or until you scroll yourself.
async function holdSpot() {
  const hash = spotHash, quit = new AbortController();
  settling = true;
  for (const ev of ['touchstart', 'wheel', 'keydown', 'pointerdown']) addEventListener(ev, () => quit.abort(), { passive: true, once: true, signal: quit.signal });
  await document.fonts?.ready;
  for (const ms of [0, 150, 400, 900]) {
    await new Promise((r) => setTimeout(r, ms));
    if (quit.signal.aborted || hash !== spotHash || location.hash !== hash) break;
    goToSpot();
  }
  quit.abort();
  if (hash === spotHash) settling = false;
}
document.addEventListener('scroll', () => { if (spotHash && !spotTimer) spotTimer = setTimeout(keepSpot, 400); }, { passive: true, capture: true });
addEventListener('mobview', (e) => {
  if (!spotHash || settling) return;
  keepSpot();
  store.keepSpot(spotHash, { view: e.detail });
  if (e.detail === 'lesson') queueMicrotask(goToSpot); // right after the switch, before a scroll can record the top of the page
});
addEventListener('pagehide', keepSpot);
document.addEventListener('visibilitychange', () => { if (document.hidden) keepSpot(); else store.sync(); });
addEventListener('pageshow', (e) => { if (e.persisted) store.sync(); });
addEventListener('storage', () => store.sync());

// ---------- keeping saved work safe ----------
function drawSaveWarning() {
  $('#save-warning')?.remove();
  if (!store.failed) return;
  document.body.append(h('div', { id: 'save-warning', class: 'save-warning', role: 'alert' },
    h('p', {}, h('b', {}, 'Your progress is not being saved. '), 'This browser’s storage is full or blocked. Download a backup before you close this page.'),
    h('div', { class: 'row' },
      h('button', { class: 'primary', type: 'button', onclick: downloadBackup }, 'Download backup'),
      h('button', { class: 'quiet', type: 'button', onclick: () => $('#save-warning').remove() }, 'Hide'))));
}
const downloadBackup = () => download('almanac-progress.json', JSON.stringify(store.get(), null, 2), 'application/json');
addEventListener('savestate', drawSaveWarning);
// Ask the browser not to clear this site when the phone runs low on space. Only once there is work to lose.
let asked = false;
async function askToKeep() {
  const s = store.get();
  if (asked || !navigator.storage?.persist || ![s.built, s.drafts, s.read, s.notes].some((o) => Object.keys(o).length)) return;
  asked = true;
  try { if (!(await navigator.storage.persisted())) await navigator.storage.persist(); } catch { /* not supported */ }
}
addEventListener('progress', askToKeep);

// ---------- routing ----------
let jump = null, first = true;
async function route() {
  clearTimeout(spotTimer); spotTimer = 0; spotHash = ''; settling = false;
  const [, kind, slug, extra] = (location.hash || '#/').split('/');
  const x = everything.find((y) => y.kind === kind && y.slug === slug);
  page = null;
  if (kind !== 's') dock.clear();
  document.body.classList.remove('menu');
  $('#menu').setAttribute('aria-expanded', 'false');
  setMobNav(false);
  try {
    if (x?.kind === 's') { setTitle(x.title); const text = await body(x); page = { x, text }; page.live = await stepPage(main, x, text); }
    else if (x?.kind === 'b' && extra === 'quiz') { setTitle(`Quiz: ${x.title}`); await quizPage(main, x); }
    else if (x?.kind === 'b') { setTitle(x.title); const text = await body(x); page = { x, text }; if (extra === 'scratch') page.live = await scratchPage(main, x); else projectPage(main, x, text); }
    else if (x) await chapter(x);
    else if (kind === 'projects') { setTitle('Projects'); projectsCatalog(main); }
    else if (kind === 'terms') { setTitle('Terms'); termsPage(main, slug, theoryHubTabs('terms')); }
    else if (kind === 'theory') theory();
    else if (kind === 'roadmap') { setTitle('Roadmap'); roadmapPage(main, (head) => { jump = head; }); }
    else if (kind === 'playground') playground();
    else if (kind === 'review') await review();
    else if (kind === 'library') await library();
    else { setTitle(''); home(main); }
  } catch (e) { main.replaceChildren(h('div', { class: 'page plain' }, h('h1', {}, 'This page did not open'), h('p', {}, e.message), h('p', {}, h('a', { href: '#/' }, 'Back to Home')))); }
  document.body.classList.toggle('at-home', x?.kind !== 's');
  document.documentElement.classList.toggle('at-step', location.hash.startsWith('#/s/')); // lessons scroll inside their panes
  document.body.classList.toggle('at-step', x?.kind === 's');
  drawNav(slug);
  document.querySelectorAll('.tools a, #mob-nav a').forEach((a) => (
    (a.hash === '#/' && !kind) ||
    (a.hash === '#/projects' && ['projects', 'b', 's', 'p'].includes(kind)) ||
    (a.hash === '#/theory' && ['theory', 'c', 'terms', 'review'].includes(kind)) ||
    (a.hash === `#/${kind}` && Boolean(kind))
      ? a.setAttribute('aria-current', 'page')
      : a.removeAttribute('aria-current')
  ));
  $('#lib-btn')?.classList.toggle('on', kind === 'library');
  if (!$('#tutor').hidden) drawTutor();
  const target = jump && [...main.querySelectorAll('h2')].find((n) => n.textContent.trim() === jump.replace(/[`*]/g, '').trim());
  jump = null;
  if (target) target.scrollIntoView(); else scrollTo(0, 0);
  const here = location.hash;
  if (page && (keepsSpot(here) || (x?.kind === 'b' && extra === 'scratch')) && store.get().lastPage !== here) store.save((s) => { s.lastPage = here; }, { quiet: true });
  if (page && keepsSpot(here)) {
    spotHash = here;
    // A finished page opens at the top when you come back to it. A reload always returns to your place.
    if (!target && (first || !pageDone(x))) {
      const spot = store.get().spots[here];
      if (spot?.view === 'code' && !wide.matches) { settling = true; page.live?.setView?.('code'); settling = false; }
      else if (goToSpot()) holdSpot();
    }
  }
  if (!first && !dock.term) main.focus({ preventScroll: true });
  first = false;
}
addEventListener('hashchange', route);
addEventListener('progress', () => { drawDue(); drawNav(page?.x.slug); });
// ---------- theme toggle (Light / Dark / System) ----------
const SUN_SVG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';
const MOON_SVG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>';
const sysDark = matchMedia('(prefers-color-scheme: dark)');
function effectiveTheme() {
  const saved = store.get().theme;
  if (saved === 'light' || saved === 'dark') return saved;
  return sysDark.matches ? 'dark' : 'light';
}
function syncThemeUI() {
  const cur = effectiveTheme(), next = cur === 'dark' ? 'light' : 'dark';
  const btn = $('#theme-toggle');
  if (btn) {
    btn.innerHTML = `${cur === 'dark' ? SUN_SVG : MOON_SVG}<span>${cur === 'dark' ? 'Light' : 'Dark'}</span>`;
    btn.setAttribute('aria-label', `Switch to ${next} mode`);
    btn.title = `Switch to ${next} mode`;
  }
  const meta = $('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', cur === 'dark' ? '#0e0e10' : '#f4f4f5');
  const sel = $('#theme');
  if (sel) sel.value = store.get().theme || '';
}
function applyTheme(mode) {
  store.save((s) => { s.theme = mode; });
  const root = document.documentElement;
  root.classList.add('theming'); // switch every colour at once, not each at its own hover speed
  if (mode) root.dataset.theme = mode;
  else delete root.dataset.theme;
  syncThemeUI();
  void getComputedStyle($('#theme-toggle') || root).backgroundColor;
  requestAnimationFrame(() => root.classList.remove('theming'));
}
$('#theme-toggle')?.addEventListener('click', () => applyTheme(effectiveTheme() === 'dark' ? 'light' : 'dark'));
sysDark.addEventListener?.('change', syncThemeUI);
syncThemeUI();

function setMobNav(open) {
  const drawer = $('#mob-nav'), btn = $('#mob-menu');
  if (!drawer || !btn) return;
  document.body.classList.toggle('mob-nav-open', open);
  btn.setAttribute('aria-expanded', String(open));
  drawer.setAttribute('aria-hidden', String(!open));
  drawer.inert = !open;
  if (open) {
    document.body.classList.remove('menu');
    $('#menu')?.setAttribute('aria-expanded', 'false');
  }
}
$('#mob-menu')?.addEventListener('click', () => setMobNav(!document.body.classList.contains('mob-nav-open')));
$('#mob-nav-close')?.addEventListener('click', () => setMobNav(false));
$('#mob-nav-bg')?.addEventListener('click', () => setMobNav(false));
$('#mob-nav')?.addEventListener('click', (e) => { if (e.target.closest('a')) setMobNav(false); });
matchMedia('(min-width: 761px)').addEventListener?.('change', (e) => { if (e.matches) setMobNav(false); });

$('#menu').addEventListener('click', () => {
  setMobNav(false);
  const on = document.body.classList.toggle('menu');
  $('#menu').setAttribute('aria-expanded', on);
});
$('#search').addEventListener('click', openFinder);
$('#ask').addEventListener('click', toggleTutor);
addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (!$('#finder').open) openFinder(); }
  if (e.key === 'Escape' && document.body.classList.contains('mob-nav-open')) setMobNav(false);
  else if (e.key === 'Escape' && document.body.classList.contains('menu')) $('#menu').click();
  else if (e.key === 'Escape' && dock.term && !$('#finder').open) dock.back();
});
drawDue();
askToKeep();
await route();
navigator.serviceWorker?.register('/sw.js').catch(() => {});
