// Flashcards, puzzles, quick quizzes, outside links and the roadmap page.
import { h, store, bumpActivity } from '/util.js';
import { grade } from '/render.js';
import { parseStep, parseTeasers, parseLinks, parseRoadmap } from '/steps.js';
import { P, terms, choices, richInline, isBuilt, bookTopic, findTerms } from '/build.js';

let M, body, builds, steps, data;
export function setupPractice(ctx) {
  ({ M, body } = ctx); steps = M.steps; builds = M.builds;
  data = { teasers: parseTeasers(P.teasers), links: parseLinks(P.links), roadmap: parseRoadmap(P.roadmap) };
}
const shuffle = (list) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const projectName = (slug) => builds.find((b) => b.slug === slug)?.title;

// ---------- flashcards: unified study deck with spaced-repetition mastery ----------
const GAPS = [1, 3, 7, 16, 35, 80];
const KIND_LABEL = { ai: 'AI engineering', software: 'Software basics', ops: 'Production' };
export const boxOf = (slug) => store.get().cards[`term:${slug}`]?.box ?? -1;
export const nextDaysFor = (box) => GAPS[Math.min(Math.max(box, 0) + 1, GAPS.length - 1)];
export const masteryOf = (box) => (box < 0 ? { cls: 'new', text: 'New' } : box === 0 ? { cls: 'learn', text: 'Learning' } : box <= 2 ? { cls: 'good', text: `Familiar · ${GAPS[box]}d` } : { cls: 'master', text: `Mastered · ${GAPS[box]}d` });

export const cardsOf = (s) => { const own = P.projects[s.project].parts[s.slug].terms, more = findTerms(`${s.title}. ${s.gives}. ${s.prod || ''}`).found; return [...new Set([...own, ...more])].filter((slug) => terms.has(slug)).slice(0, 5); };

export function deck(slugs, { title = 'Flashcards', say, collapsible = false } = {}) {
  const valid = [...new Set(slugs)].filter((slug) => terms.has(slug));
  if (!valid.length) return '';
  let open = !collapsible;
  let mode = 'term'; // 'term' | 'heard'
  let queue = [...valid].sort((a, b) => boxOf(a) - boxOf(b)).slice(0, 12);
  let doneSet = new Set();
  let flipped = false;
  const batch = [...queue], total = batch.length;
  const hasHeard = batch.filter((s) => terms.get(s)?.heard).length >= Math.ceil(total / 2);

  const count = h('span', { class: 'fc-stat' });
  const barFill = h('i');
  const pills = h('div', { class: 'fc-pills', role: 'list', 'aria-label': 'Terms in this deck' });
  const stage = h('div', { class: 'fc-stage' });
  const modeName = `fcm-${Math.random().toString(36).slice(2)}`;
  const modeBar = hasHeard && h('fieldset', { class: 'seg fc-mode' },
    h('legend', { class: 'sr' }, 'Card prompt style'),
    h('div', {}, [['term', 'Term first'], ['heard', 'Heard at work']].map(([m, label]) =>
      h('label', {}, h('input', { type: 'radio', name: modeName, checked: m === mode, onchange: () => { mode = m; flipped = false; draw(false); } }), h('span', {}, label)))));

  const renderPills = () => {
    const active = queue[0];
    pills.replaceChildren(...batch.map((slug) => {
      const t = terms.get(slug), b = boxOf(slug), m = masteryOf(b);
      const isDone = doneSet.has(slug), isCur = open && slug === active;
      if (!open) {
        return h('button', { type: 'button', class: `fc-pill ${m.cls}`, 'data-term': slug, title: `${t.name} (${m.text}) — click to inspect` }, h('i', { class: 'fc-dot', 'aria-hidden': 'true' }), t.name);
      }
      return h('button', { type: 'button', class: `fc-pill ${m.cls}${isCur ? ' cur' : ''}${isDone ? ' done' : ''}`, 'aria-current': isCur ? 'true' : null, onclick: () => {
        if (isDone) { doneSet.delete(slug); queue.unshift(slug); }
        else { queue = [slug, ...queue.filter((x) => x !== slug)]; }
        flipped = false; draw(true);
      } }, h('i', { class: 'fc-dot', 'aria-hidden': 'true' }), t.name);
    }));
  };

  let curFlip = null, curAgain = null, curGot = null;
  const draw = (focus = false) => {
    const known = doneSet.size;
    const familiarCount = valid.filter((s) => boxOf(s) >= 1).length;
    count.textContent = open
      ? (queue.length ? `${known} of ${total} done` : `All ${total} reviewed`)
      : `${familiarCount} of ${valid.length} familiar`;
    barFill.style.width = `${Math.round(((open ? known : familiarCount) / Math.max(1, open ? total : valid.length)) * 100)}%`;
    renderPills();
    curFlip = curAgain = curGot = null;
    if (!open) { stage.replaceChildren(); return; }
    if (!queue.length) {
      const restart = h('button', { class: 'quiet', type: 'button', onclick: () => { queue = [...batch]; doneSet = new Set(); flipped = false; draw(true); } }, 'Drill again');
      const more = valid.length > total && h('button', { class: 'primary', type: 'button', onclick: () => root.replaceWith(deck(valid, { title, say, collapsible: false })) }, `Practice next ${Math.min(12, valid.length - total)} cards`);
      stage.replaceChildren(h('div', { class: 'cardend' },
        h('b', {}, total === 1 ? 'Locked in.' : `All ${total} cards reviewed.`),
        h('p', {}, total === 1 ? 'This term is scheduled in Review right before you would forget it.' : 'Each term is now scheduled in Review on a spaced interval based on how well you knew it.'),
        h('div', { class: 'row' }, more, restart, h('a', { class: 'quiet', href: '#/review' }, 'Open Review'))));
      return;
    }
    const slug = queue[0], t = terms.get(slug), b = boxOf(slug), m = masteryOf(b), nextD = nextDaysFor(b);
    const kindLbl = KIND_LABEL[t.kind] || 'Term';
    const stackCls = queue.length > 2 ? ' stack-2' : queue.length > 1 ? ' stack-1' : '';
    const answer = (right) => {
      grade(`term:${t.slug}`, right);
      store.save((s) => { (s.met ??= {})[t.slug] ??= Date.now(); });
      queue.shift();
      if (right) doneSet.add(t.slug);
      else queue.splice(Math.min(2, queue.length), 0, t.slug);
      flipped = false;
      draw(true);
    };
    if (!flipped) {
      const useHeard = mode === 'heard' && t.heard;
      const front = h('button', { type: 'button', class: `fc-card front${stackCls}`, onclick: () => { flipped = true; draw(true); } },
        h('div', { class: 'fc-top' },
          h('span', { class: 'fc-kind' }, useHeard ? 'Heard at work' : kindLbl),
          h('span', { class: `fc-badge ${m.cls}` }, m.text)),
        h('div', { class: 'fc-body' },
          useHeard
            ? h('p', { class: 'fc-quote' }, `“${t.heard}”`)
            : h('strong', { class: 'fc-term' }, t.name),
          h('span', { class: 'fc-prompt' }, useHeard ? 'What does your teammate mean? Explain it, then click or press Space to flip.' : 'Explain it in your own words, then click or press Space to flip.')),
        h('div', { class: 'fc-foot' },
          h('span', { class: 'muted' }, `${queue.length} left in this batch`),
          h('span', { class: 'fc-flip-cta' }, 'Flip card ↵')));
      curFlip = front;
      stage.replaceChildren(front);
      if (focus) front.focus({ preventScroll: true });
      return;
    }
    const againBtn = h('button', { class: 'quiet fc-again', type: 'button', onclick: () => answer(false) }, 'Still learning', h('kbd', {}, '1'));
    const gotBtn = h('button', { class: 'primary fc-got', type: 'button', onclick: () => answer(true) }, `Got it · ${nextD}d`, h('kbd', {}, '2'));
    curAgain = againBtn; curGot = gotBtn;
    const back = h('div', { class: `fc-card back${stackCls}` },
      h('div', { class: 'fc-top' },
        h('div', { class: 'fc-title-row' }, h('strong', {}, t.name), h('span', { class: `fc-badge ${m.cls}` }, m.text)),
        h('button', { class: 'quiet fc-inspect', type: 'button', 'data-term': t.slug }, 'Full term card')),
      h('p', { class: 'fc-def', html: richInline(t.what) }),
      t.use && h('p', { class: 'fc-use', html: `<b>Why it matters:</b> ${richInline(t.use)}` }),
      t.prod && h('p', { class: 'fc-prod', html: `<b>In production:</b> ${richInline(t.prod)}` }),
      t.heard && h('div', { class: 'fc-heard' },
        h('p', { class: 'fc-heard-q' }, `“${t.heard}”`),
        t.means && h('p', { html: `<b>Meaning:</b> ${richInline(t.means)}` })),
      h('div', { class: 'fc-rate' }, againBtn, gotBtn));
    stage.replaceChildren(back);
    if (focus) gotBtn.focus({ preventScroll: true });
  };

  const toggleBtn = collapsible && h('button', { class: 'quiet fc-toggle', type: 'button', 'aria-expanded': 'false', onclick: () => {
    open = !open;
    flipped = false;
    toggleBtn.setAttribute('aria-expanded', String(open));
    toggleBtn.textContent = open ? 'Hide flashcards' : `Practice flashcards (${total})`;
    root.classList.toggle('is-open', open);
    if (modeWrap) modeWrap.hidden = !open;
    draw(open);
  } }, `Practice flashcards (${total})`);
  const modeWrap = modeBar ? h('div', { class: 'fc-toolbar', hidden: !open }, modeBar) : null;
  const root = h('section', { class: `deck${collapsible ? ' is-collapsible' : ''}${open ? ' is-open' : ''}` },
    h('div', { class: 'deckhead' },
      h('div', { class: 'deck-title' }, h('h2', {}, title), count),
      toggleBtn),
    say && h('p', { class: 'deck-say muted' }, say),
    h('div', { class: 'fc-prog', 'aria-hidden': 'true' }, barFill),
    pills,
    modeWrap,
    stage);

  root.addEventListener('keydown', (e) => {
    if (!open || e.target.closest('input, textarea, select')) return;
    if (e.key === ' ' && !flipped && curFlip && e.target !== curFlip) { e.preventDefault(); curFlip.click(); }
    else if (flipped && (e.key === '1' || e.key === 'ArrowLeft') && curAgain) { e.preventDefault(); curAgain.click(); }
    else if (flipped && (e.key === '2' || e.key === 'ArrowRight') && curGot) { e.preventDefault(); curGot.click(); }
  });
  draw(false);
  return root;
}

// ---------- one puzzle at the end of a lesson ----------
export const teaserOf = (slug) => data.teasers[slug];
export const teaser = (s) => { const t = teaserOf(s.slug); return t && h('section', { class: 'teaser' }, h('h2', {}, 'Brain teaser'), choices(t, `tease:${s.slug}`, h('p', { class: 'ask', html: richInline(t.q) }))); };

// ---------- where to go next, outside ----------
const HOW = { read: 'Read', watch: 'Watch', practise: 'Practise' };
export function further(test, title = 'Go further') {
  const list = data.links.filter(test);
  return list.length > 0 && h('section', { class: 'further' }, h('h2', {}, title), h('ul', {}, list.map((l) => h('li', {}, h('span', { class: `how ${l.how}` }, HOW[l.how]), h('div', {}, h('a', { href: l.url, target: '_blank', rel: 'noopener noreferrer' }, l.title), h('p', {}, l.why))))));
}

// ---------- a quick quiz over a whole project ----------
async function questions(project) {
  const mine = steps.filter((s) => s.project === project);
  return (await Promise.all(mine.map(async (s) => {
    const own = parseStep(await body({ ...s, kind: 's' })).filter((b) => b.kind === 'predict' || b.kind === 'work').map((b) => ({ s, who: b.kind === 'work' && b.who, q: b.q || b.text.replace(/^"|"$/g, ''), options: b.options }));
    return [...own, ...(teaserOf(s.slug) ? [{ s, ...teaserOf(s.slug) }] : [])];
  }))).flat();
}
export async function quizPage(main, b, size = 8) {
  const box = h('div', { class: 'quizbox' }), pool = await questions(b.slug);
  main.replaceChildren(h('article', { class: 'page plain' }, h('header', {}, h('p', { class: 'where' }, h('a', { href: `#/b/${b.slug}` }, b.title)), h('h1', {}, 'Quick quiz'), h('p', { class: 'lede' }, `${Math.min(size, pool.length)} scenario questions pulled from across this project. Your first pick counts toward your score.`)), box));
  const start = () => {
    const picked = shuffle(pool).slice(0, size), missed = []; let right = 0;
    const show = (i) => {
      if (i === picked.length) {
        const again = h('button', { class: 'primary', onclick: start }, 'Try another round');
        box.replaceChildren(h('p', { class: 'score' }, h('b', {}, `${right} of ${picked.length}`), right === picked.length ? ' Clean sweep — you nailed every one.' : right * 2 >= picked.length ? ' Solid run. Review the missed ones below to lock them in.' : ' Good warm-up — revisit the linked lessons below and try another round.'),
          missed.length > 0 && h('ul', { class: 'missed' }, missed.map((m) => h('li', {}, h('a', { href: `#/s/${m.s.slug}` }, m.s.title), h('p', { class: 'muted', html: richInline(m.q) }), h('p', { html: `<b>${richInline(m.options.find((o) => o.right).text)}</b> ${richInline(m.options.find((o) => o.right).reply)}` })))),
          h('div', { class: 'row' }, again, h('a', { class: 'second', href: `#/b/${b.slug}` }, 'Back to the project'), h('a', { class: 'quiet', href: '#/review' }, 'More in Review')));
        again.focus({ preventScroll: true });
        return;
      }
      const q = picked[i], next = h('button', { class: 'primary', hidden: true, onclick: () => show(i + 1) }, i + 1 === picked.length ? 'See the result' : 'Next question');
      let first = true;
      const prompt = q.who ? h('div', { class: 'chat' }, h('p', { class: 'who' }, q.who), h('p', { class: 'bubble', html: richInline(q.q) })) : h('p', { class: 'ask', html: richInline(q.q) });
      box.replaceChildren(h('p', { class: 'muted' }, `Question ${i + 1} of ${picked.length}`), choices({ options: shuffle(q.options) }, null, prompt, (o) => { if (first) { first = false; if (o.right) right += 1; else missed.push(q); next.hidden = false; } }), next);
    };
    show(0);
  };
  if (pool.length) start(); else box.replaceChildren(h('p', {}, 'This project has no questions yet.'));
}

// ---------- practise ahead, from the Review page ----------
export function practiseAhead() {
  const spot = h('div', { class: 'ahead-deck' });
  const which = h('select', { id: 'deckof', onchange: () => { if (spot.children.length) mountDeck(); } }, builds.map((b) => h('option', { value: b.slug }, b.title)));
  const last = steps.find((s) => s.slug === store.get().lastStep); if (last) which.value = last.project;
  const mountDeck = () => {
    const b = builds.find((x) => x.slug === which.value), ts = termsOf(b.slug);
    spot.replaceChildren(ts.length ? deck(ts, { title: `${b.title} flashcards`, say: 'Drill the vocabulary from this project on demand — answers still update your spaced-repetition schedule.' }) : h('p', { class: 'muted' }, 'This project introduces Python basics without AI glossary terms yet.'));
  };
  return h('section', { class: 'ahead' },
    h('div', { class: 'ahead-head' },
      h('h2', {}, 'Practice studio'),
      h('p', { class: 'muted' }, 'Drill any project’s vocabulary or take a scenario quiz whenever you want extra reps — even when no cards are due.')),
    h('div', { class: 'row ahead-bar' },
      h('label', { for: 'deckof', class: 'sr' }, 'Project'),
      which,
      h('button', { class: 'primary', type: 'button', onclick: mountDeck }, 'Open flashcards'),
      h('button', { class: 'quiet', type: 'button', onclick: () => { location.hash = `#/b/${which.value}/quiz`; } }, 'Quick quiz')),
    spot);
}
export const termsOf = (project) => {
  const mine = steps.filter((s) => s.project === project);
  const taught = mine.flatMap((s) => P.projects[s.project].parts[s.slug].terms);
  const mentioned = mine.flatMap(cardsOf);
  return [...new Set([...taught, ...mentioned])].filter((slug) => terms.has(slug));
};

// ---------- the roadmap ----------
const knows = (r) => { const st = store.get(); if (r.kind === 's') return Boolean(st.built[r.slug]); if (r.kind === 'c') return Boolean(st.read[r.slug]); if (r.kind === 't') return Boolean(st.met?.[r.slug]); const ss = steps.filter((s) => s.project === r.slug); return ss.length > 0 && ss.every(isBuilt); };
export function roadmapPage(main, jump) {
  const label = (r) => (r.kind === 't' ? terms.get(r.slug)?.name : r.kind === 'b' ? projectName(r.slug) : r.kind === 's' ? steps.find((s) => s.slug === r.slug)?.title : r.head || M.chapters.find((c) => c.slug === r.slug)?.title) || r.slug;
  const KIND = { b: 'Project', s: 'Step', c: 'Theory', t: 'Term' };
  const ticked = (t) => store.get().know?.[t.name] ?? t.refs.every(knows);
  const all = data.roadmap.flatMap((g) => g.topics);
  const sumTxt = h('span', { class: 'rm-sum-txt', role: 'status' });
  const sumBar = h('i');
  const bars = new Map(), rows = [];
  const only = h('input', { type: 'checkbox', id: 'openonly', onchange: () => count() });

  const count = () => {
    const totalDone = all.filter(ticked).length;
    const totalPct = Math.round((totalDone / Math.max(1, all.length)) * 100);
    sumTxt.textContent = `${totalDone} of ${all.length} topics (${totalPct}%)`;
    sumBar.style.width = `${totalPct}%`;
    for (const g of data.roadmap) {
      const n = g.topics.filter(ticked).length, pct = Math.round((n / Math.max(1, g.topics.length)) * 100), b = bars.get(g);
      b.fill.style.width = `${pct}%`;
      b.railFill.style.width = `${pct}%`;
      b.text.textContent = `${n}/${g.topics.length}`;
      b.card.classList.toggle('done', n === g.topics.length);
      b.railItem.classList.toggle('done', n === g.topics.length);
      b.railItem.classList.toggle('started', n > 0 && n < g.topics.length);
    }
    for (const { t, el } of rows) {
      const d = ticked(t);
      el.classList.toggle('done', d);
      el.hidden = only.checked && d;
    }
  };

  const groups = data.roadmap.map((g, i) => {
    const fill = h('i'), railFill = h('i'), text = h('span', { class: 'rm-ph-cnt' });
    const num = String(i + 1).padStart(2, '0');
    const railItem = h('button', {
      type: 'button',
      class: 'rm-rail-btn',
      onclick: () => { const el = document.getElementById(`road${i}`); el?.scrollIntoView({ behavior: 'smooth', block: 'start' }); el?.querySelector('h2')?.focus({ preventScroll: true }); },
    },
      h('span', { class: 'rm-rail-num' }, num),
      h('span', { class: 'rm-rail-name' }, g.name),
      h('span', { class: 'rm-rail-bar', 'aria-hidden': 'true' }, railFill));

    const nodes = h('div', { class: 'rm-nodes' }, g.topics.map((t, k) => {
      const tick = h('input', { type: 'checkbox', id: `t${i}-${k}`, checked: ticked(t), onchange: () => { store.save((s) => { (s.know ??= {})[t.name] = tick.checked; if (tick.checked) bumpActivity(s, 'terms'); }); count(); } });
      const el = h('div', { class: `rm-node${ticked(t) ? ' done' : ''}` },
        h('div', { class: 'rm-node-top' },
          h('label', { class: 'rm-chk', for: tick.id }, tick, h('span', { class: 'rm-chk-box', 'aria-hidden': 'true' }), h('b', {}, t.name))),
        h('div', { class: 'rm-refs' }, t.refs.map((r) =>
          h('a', {
            class: `rm-ref${knows(r) ? ' met' : ''}`,
            href: r.kind === 't' ? `#/terms/${r.slug}` : `#/${r.kind}/${r.slug}`,
            onclick: () => { if (r.head) jump(r.head); },
          }, h('small', {}, KIND[r.kind]), label(r)))));
      rows.push({ t, el });
      return el;
    }));

    const card = h('section', { id: `road${i}`, class: 'rm-phase' },
      h('div', { class: 'rm-marker', 'aria-hidden': 'true' }, h('span', {}, num)),
      h('div', { class: 'bn-card rm-phase-card' },
        h('div', { class: 'rm-ph-head' },
          h('div', {},
            h('h2', { tabindex: '-1' }, g.name),
            h('p', { class: 'muted' }, g.say)),
          h('div', { class: 'rm-ph-prog' },
            text,
            h('span', { class: 'bn-bar-track', 'aria-hidden': 'true' }, fill))),
        nodes));

    bars.set(g, { fill, railFill, text, card, railItem });
    return { railItem, card };
  });

  main.replaceChildren(h('article', { class: 'home rm-page' },
    h('header', { class: 'bn-card rm-hero' },
      h('div', { class: 'rm-hero-top' },
        h('div', {},
          h('h1', {}, 'AI Engineering Roadmap'),
          h('p', { class: 'muted' }, 'A stage-by-stage path from Python and model foundations to production serving. Milestones check themselves off as you complete linked lessons, or check anything you already know.')),
        h('div', { class: 'rm-hero-meta' },
          sumTxt,
          h('span', { class: 'bn-bar-track rm-sum-bar', 'aria-hidden': 'true' }, sumBar),
          h('label', { class: 'tick rm-hide', for: 'openonly' }, only, 'Hide completed'))),
      h('nav', { class: 'rm-rail', 'aria-label': 'Roadmap phases' }, groups.map((g) => g.railItem))),
    h('div', { class: 'rm-spine' }, groups.map((g) => g.card)),
    h('p', { class: 'muted rm-foot' }, 'Cross-checked against the ', h('a', { href: 'https://roadmap.sh/ai-engineer', target: '_blank', rel: 'noopener noreferrer' }, 'roadmap.sh AI Engineer track'), ' plus modern agent, eval, and inference engineering.')));
  count();
}
