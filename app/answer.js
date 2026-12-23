// Answers from the book itself, without any AI: it recognises what kind of question it is and picks the form that fits.
const ERR = [
  [/NameError: name '(\w+)'/, (m) => `Python does not know the name \`${m[1]}\`. Either it is spelled differently above, or the line that creates it has not run yet.`],
  [/KeyError: (.+)/, (m) => `A dictionary has no key ${m[1]}. Look at what is really inside it, or use \`.get()\`, which gives \`None\` instead of an error.`],
  [/IndexError/, () => 'You asked for a position that does not exist. Positions start at 0, so a list of 3 ends at 2. An empty list is the usual reason.'],
  [/TypeError: .*'NoneType'/, () => 'Something is `None`, which means “no value”. Often a function without a `return`, or a branch that forgets it.'],
  [/TypeError: .*(positional|argument)/, () => 'The function was called with the wrong number of values. Compare the call with the line that starts with `def`.'],
  [/TypeError/, () => 'Two kinds of value do not fit together, such as text and a number. `int("5")` and `str(5)` convert between them.'],
  [/ValueError/, () => 'The kind of value is right, but its content is not, as in `int("abc")`.'],
  [/AttributeError: '(\w+)' object has no attribute '(\w+)'/, (m) => `A \`${m[1]}\` has no \`${m[2]}\`. You probably hold a different kind of value than you think.`],
  [/ZeroDivisionError/, () => 'A division by zero. Ask what should happen when the list is empty.'],
  [/IndentationError|TabError/, () => 'The spaces at the start of a line do not match. Lines that belong together need the same indent, usually 4 spaces.'],
  [/SyntaxError/, () => 'Python cannot read the line. Look for a missing bracket, quote or colon, on that line or the one before.'],
  [/ModuleNotFoundError|ImportError/, () => 'The file or the name you import is not there. Check the spelling of both.'],
  [/30 seconds|endless/, () => 'The loop never ends. Check that something inside it changes the condition after `while`.'],
];
export const explainError = (text) => { for (const [re, f] of ERR) { const m = text.match(re); if (m) return f(m); } return ''; };

export function answer(q, { findTerms, terms, places, page, search, seed = 0 }) {
  const lc = q.toLowerCase(), found = findTerms(q).found.map((s) => terms.get(s)), out = [], text = (t) => out.push({ is: 'text', text: t }), pics = new Set();
  const pic = (t) => { for (const n of places.term[t.slug] || []) if (!pics.has(n)) { pics.add(n); out.push({ is: 'picture', name: n }); } };
  const next = (...qs) => out.push({ is: 'next', questions: qs.filter(Boolean).slice(0, 3) });
  const other = (t) => [...(t.not || '').matchAll(/\[\[([a-z0-9-]+)/g)].map((m) => terms.get(m[1])).find((o) => o && o !== t) || [...(t.what + (t.use || '')).matchAll(/\[\[([a-z0-9-]+)/g)].map((m) => terms.get(m[1])).find((o) => o && o !== t);
  const quiz = (list) => {
    const pool = [...terms.values()].filter((t) => t.heard && t.means), mine = [...new Set([...list, ...pool.filter((t) => list.some((x) => x.kind === t.kind))])].filter((t) => t.heard && t.means).slice(0, Math.max(3, Math.min(6, list.length)));
    for (let i = 0; i < 3 && mine.length; i++) { const t = mine.splice((seed + i) % mine.length, 1)[0], wrong = pool.filter((x) => x !== t && x.kind === t.kind); const o = [t, wrong[(seed * 7 + i * 13) % wrong.length], wrong[(seed * 11 + i * 29 + 5) % wrong.length]].filter((x, k, a) => a.indexOf(x) === k); const turn = (seed + i) % o.length; out.push({ is: 'quiz', q: `A colleague says: “${t.heard}” What does it mean?`, options: [...o.slice(turn), ...o.slice(0, turn)].map((x) => ({ text: x.means, right: x === t, why: x === t ? `It is about [[${t.slug}]]. ${t.use || ''}` : `That would be about [[${x.slug}]].` })) }); }
  };
  const onPage = (page?.terms || []).map((s) => terms.get(s)).filter(Boolean);

  if (page?.live && !found.length && /(my code|my file|error|wrong|stuck|hint|fail|does ?n.t work|not work|help)/.test(lc)) {
    const r = page.live.last, c = page.live;
    if (!r) text('You have not run it yet. Press **Run my code** and I can tell you more. Meanwhile, watch what the starting code does, line by line.');
    else if (!r.ok) { text(`Your code stopped with this:\n\n\`\`\`text\n${r.text.trim().split('\n').slice(-3).join('\n')}\n\`\`\`\n\n${explainError(r.text) || 'Read the last line first: it names the problem. The line above it says where.'}`); }
    else { const bad = r.results.filter((x) => !x.ok); if (!bad.length) text('Every check passes. A good next question: what input would still break it?'); else { const b = c.checks?.find((x) => x.label === bad[0].label); text(`${r.results.length - bad.length} of ${r.results.length} checks pass. Start with the first one that does not: **${bad[0].label}**.${bad[0].why ? ` It stopped with \`${bad[0].why}\`. ${explainError(bad[0].why)}` : ''}`); if (b) { text(`It runs this:\n\n\`\`\`python\n${b.expr}\n\`\`\`\n${b.tip ? `\nA nudge: ${b.tip}` : ''}`); } } }
    out.push({ is: 'action', do: 'watch', label: 'Watch it run, line by line' });
    next('Quiz me on this page', onPage[0] && `What is ${onPage[0].name}?`);
    return out;
  }
  if (/\b(quiz|test me|ask me)\b/.test(lc)) { text(found.length ? `About **${found.map((t) => t.name).join(', ')}**, in the words you would hear at work.` : 'In the words you would hear at work.'); quiz(found.length ? found : onPage.length ? onPage : [...terms.values()].slice(seed % 60, seed % 60 + 6)); next('Quiz me again', (found[0] || onPage[0]) && `Explain ${(found[0] || onPage[0]).name}`); return out; }
  if (found.length >= 2 && /(differen|versus|\bvs\b|compare|\bor\b|better|instead|same)/.test(lc)) {
    const [a, b] = found; out.push({ is: 'compare', items: [a, b].map((t) => ({ name: t.name, points: [t.what, t.use && `**For:** ${t.use}`, t.prod && `**At work:** ${t.prod}`].filter(Boolean) })) });
    for (const t of [a, b]) if (t.not) text(`**${t.name} is not:** ${t.not}`); pic(a); pic(b); next(`Quiz me on ${a.name} and ${b.name}`, `What is ${a.name}?`, `What is ${b.name}?`); return out;
  }
  const lab = !found.length && [[/cost|price|bill|expensive|cheap/, 'cost', 'Put in your own numbers.'], [/fit|gpu|vram|graphics card/, 'memory', 'Two things need room: the model, and a notebook for each request.'], [/slow|fast|speed|wait/, 'latency', 'People notice the wait for the first word more than the total time.']].find(([re]) => re.test(lc));
  if (lab) { text(lab[2]); out.push({ is: 'picture', name: lab[1] }); }
  if (found.length) {
    const t = found[0], o = other(t); text(`**${t.name}.** ${t.what}`); pic(t); if (t.use) text(`**What it is for.** ${t.use}`); if (t.prod) text(`**In production.** ${t.prod}`); if (t.not) text(`**Not the same as.** ${t.not}`); if (t.heard) text(`At work you hear: *“${t.heard}”* ${t.means}`);
    const s = page?.stepsOf?.(t) || []; if (s.length) text(`You build it in ${s.slice(0, 2).map((x) => `**${x.title}**`).join(' and ')}.`);
    if (found[1]) text(`You also mentioned **${found[1].name}**. ${found[1].what}`);
    next(o && `What is the difference between ${t.name} and ${o.name}?`, `Quiz me on ${t.name}`, found[1] && `Explain ${found[1].name}`); return out;
  }
  if (!lab && page && /(this|here|page|explain|simpl|hard)/.test(lc) && page.pictures?.length) { text(page.summary || 'This page in one picture.'); page.pictures.forEach((n) => out.push({ is: 'picture', name: n })); next('Quiz me on this page', ...onPage.slice(0, 2).map((t) => `What is ${t.name}?`)); return out; }
  const hits = search?.(q) || [];
  if (hits.length) { out.push({ is: 'text', text: lab ? 'More about it in the book:' : 'These places in the book come closest:' }); out.push({ is: 'links', items: hits }); } else if (!lab) text('The book has nothing on that. Try a technical word, such as “embedding” or “rate limit”.');
  next(...(onPage.length ? onPage : ['rag', 'agent', 'embedding'].map((s) => terms.get(s))).slice(0, 3).map((t) => t && `What is ${t.name}?`));
  return out;
}
