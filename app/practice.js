// Flashcards, puzzles, quick quizzes, outside links and the roadmap page.
import { h, store } from '/util.js';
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

// ---------- flashcards: say it, turn it, be honest ----------
const boxOf = (slug) => store.get().cards[`term:${slug}`]?.box ?? -1;
export const cardsOf = (s) => { const own = P.projects[s.project].parts[s.slug].terms, more = findTerms(`${s.title}. ${s.gives}. ${s.prod || ''}`).found; return [...new Set([...own, ...more])].slice(0, 5); };
export function deck(slugs, { title = 'Flashcards', say } = {}) {
  // A big project has more words than one sitting can hold: take the least known first.
  let queue = [...slugs].sort((a, b) => boxOf(a) - boxOf(b)).slice(0, 12), known = 0;
  const total = queue.length, host = h('div', { class: 'cardhost' }), count = h('span', { class: 'muted' });
  const draw = (focus) => {
    count.textContent = queue.length ? `${known} of ${total} known` : '';
    if (!queue.length) { host.replaceChildren(h('p', { class: 'cardend' }, total === 1 ? 'You know it. It comes back in Review.' : `You know all ${total}. They come back in Review, just before you would forget them.`), slugs.length > total && h('div', { class: 'row' }, h('button', { class: 'quiet', onclick: () => host.closest('.deck').replaceWith(deck(slugs, { title, say })) }, 'Take the next cards'))); return; }
    const t = terms.get(queue[0]);
    const turn = h('button', { class: 'card front', onclick: () => {
      const answer = (right) => { grade(`term:${t.slug}`, right); store.save((s) => { (s.met ??= {})[t.slug] ??= Date.now(); }); queue.shift(); if (right) known += 1; else queue.push(t.slug); draw(true); };
      const yes = h('button', { class: 'primary', onclick: () => answer(true) }, 'I knew it');
      host.replaceChildren(h('div', { class: 'card back' }, h('b', {}, t.name), h('p', { html: richInline(t.what) }), h('p', { html: `<b>What for:</b> ${richInline(t.use)}` })), h('div', { class: 'row' }, yes, h('button', { class: 'quiet', onclick: () => answer(false) }, 'Not yet')));
      yes.focus({ preventScroll: true });
    } }, h('b', {}, t.name), h('span', {}, 'Say what it means, then turn the card'));
    host.replaceChildren(turn);
    if (focus) turn.focus({ preventScroll: true });
  };
  draw();
  return h('section', { class: 'deck' }, h('div', { class: 'deckhead' }, h('h2', {}, title), count), say && h('p', {}, say), host);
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
  main.replaceChildren(h('article', { class: 'page plain' }, h('header', {}, h('p', { class: 'where' }, h('a', { href: `#/b/${b.slug}` }, b.title)), h('h1', {}, 'Quick quiz'), h('p', { class: 'lede' }, `${Math.min(size, pool.length)} questions from anywhere in this project. Only your first answer counts.`)), box));
  const start = () => {
    const picked = shuffle(pool).slice(0, size), missed = []; let right = 0;
    const show = (i) => {
      if (i === picked.length) {
        const again = h('button', { class: 'primary', onclick: start }, 'Another round');
        box.replaceChildren(h('p', { class: 'score' }, h('b', {}, `${right} of ${picked.length}`), right === picked.length ? ' All of them.' : right * 2 >= picked.length ? ' Good. Look at the ones you missed.' : ' Worth another walk through these lessons.'),
          missed.length > 0 && h('ul', { class: 'missed' }, missed.map((m) => h('li', {}, h('a', { href: `#/s/${m.s.slug}` }, m.s.title), h('p', { class: 'muted', html: richInline(m.q) }), h('p', { html: `<b>${richInline(m.options.find((o) => o.right).text)}</b> ${richInline(m.options.find((o) => o.right).reply)}` })))),
          h('div', { class: 'row' }, again, h('a', { class: 'second', href: `#/b/${b.slug}` }, 'Back to the project')));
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
  const spot = h('div'), which = h('select', { id: 'deckof' }, builds.map((b) => h('option', { value: b.slug }, b.title)));
  const last = steps.find((s) => s.slug === store.get().lastStep); if (last) which.value = last.project;
  const cards = () => { const b = builds.find((x) => x.slug === which.value); spot.replaceChildren(deck(termsOf(b.slug), { title: b.title })); };
  return h('section', { class: 'ahead' }, h('h2', {}, 'Practise ahead'), h('p', {}, 'Take any project, whether or not something is due.'), h('div', { class: 'row' }, h('label', { for: 'deckof' }, 'Project'), which), h('div', { class: 'row' }, h('button', { class: 'primary', onclick: cards }, 'Flashcards'), h('button', { class: 'quiet', onclick: () => { location.hash = `#/b/${which.value}/quiz`; } }, 'Quick quiz')), spot);
}
export const termsOf = (project) => [...new Set(steps.filter((s) => s.project === project).flatMap(cardsOf))];

// ---------- the roadmap ----------
const knows = (r) => { const st = store.get(); return r.kind === 's' ? Boolean(st.built[r.slug]) : r.kind === 'c' ? Boolean(st.read[r.slug]) : r.kind === 't' ? Boolean(st.met?.[r.slug]) : steps.filter((s) => s.project === r.slug).every(isBuilt); };
export function roadmapPage(main, jump) {
  const label = (r) => (r.kind === 't' ? terms.get(r.slug).name : r.kind === 'b' ? projectName(r.slug) : r.kind === 's' ? steps.find((s) => s.slug === r.slug).title : r.head || M.chapters.find((c) => c.slug === r.slug).title);
  const KIND = { b: 'Project', s: 'Lesson', c: 'Theory', t: 'Term' };
  const ticked = (t) => store.get().know?.[t.name] ?? t.refs.every(knows);
  const all = data.roadmap.flatMap((g) => g.topics), sum = h('p', { class: 'lede', role: 'status' }), bars = new Map(), rows = [];
  const only = h('input', { type: 'checkbox', id: 'openonly', onchange: () => count() });
  const count = () => {
    sum.textContent = `${all.filter(ticked).length} of ${all.length} topics known. One ticks itself when you have finished everything it links to. Tick the others yourself if you know them.`;
    for (const g of data.roadmap) { const n = g.topics.filter(ticked).length, b = bars.get(g); b.fill.style.width = `${(n / g.topics.length) * 100}%`; b.text.textContent = `${n}/${g.topics.length}`; }
    for (const { t, el } of rows) el.hidden = only.checked && ticked(t);
  };
  const groups = data.roadmap.map((g, i) => {
    const fill = h('i'), text = h('small'); bars.set(g, { fill, text });
    return { nav: h('li', {}, h('a', { href: '#/roadmap', onclick: (e) => { e.preventDefault(); const el = document.getElementById(`road${i}`); el.scrollIntoView(); el.querySelector('h2').focus({ preventScroll: true }); } }, g.name, text, h('span', { class: 'track' }, fill))),
      el: h('section', { id: `road${i}` }, h('h2', { tabindex: '-1' }, g.name), h('p', { class: 'muted' }, g.say), h('ul', { class: 'topics' }, g.topics.map((t, k) => {
        const tick = h('input', { type: 'checkbox', id: `t${i}-${k}`, checked: ticked(t), onchange: () => { store.save((s) => { (s.know ??= {})[t.name] = tick.checked; }); count(); } });
        const el = h('li', {}, tick, h('div', {}, h('label', { for: tick.id }, t.name), h('ul', { class: 'to' }, t.refs.map((r) => h('li', { class: knows(r) ? 'met' : '' }, h('small', {}, KIND[r.kind]), h('a', { href: r.kind === 't' ? `#/terms/${r.slug}` : `#/${r.kind}/${r.slug}`, onclick: () => { if (r.head) jump(r.head); } }, label(r)))))));
        rows.push({ t, el }); return el;
      }))) };
  });
  main.replaceChildren(h('article', { class: 'roadmap' }, h('header', {}, h('h1', {}, 'Roadmap'), sum,
    h('p', {}, 'Everything an AI engineer is expected to know, and where you learn it here. The list of topics was checked against the ', h('a', { href: 'https://roadmap.sh/ai-engineer', target: '_blank', rel: 'noopener noreferrer' }, 'AI engineer roadmap on roadmap.sh'), ' and its neighbours on agents and inference.'),
    h('label', { class: 'tick', for: 'openonly' }, only, 'Show only what is still open')), h('ol', { class: 'roadnav' }, groups.map((g) => g.nav)), groups.map((g) => g.el)));
  count();
}
