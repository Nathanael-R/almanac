// Answers from the book itself, without any AI: it recognises what kind of question it is and picks the form that fits.
const ERR = [
  [/NameError: name '(\w+)'/, (m) => `Python doesn't recognize the name \`${m[1]}\` yet. Check for a typo, or make sure the line that defines \`${m[1]}\` runs before you use it.`],
  [/KeyError: (.+)/, (m) => `That dictionary doesn't contain the key ${m[1]}. Print or inspect its keys first, or use \`.get()\` to safely return \`None\` (or a default) instead of crashing.`],
  [/IndexError/, () => 'You tried to read a list position that isn’t there. Remember Python counts from 0 (so a 3-item list only has positions 0, 1, and 2), and an empty list has none.'],
  [/TypeError: .*'NoneType'/, () => 'A value turned out to be `None` ("nothing"). Most often, a function forgot a `return` statement or hit an `if`/`else` branch that didn’t return anything.'],
  [/TypeError: .*(positional|argument)/, () => 'The function received a different number of arguments than it expects. Compare the call site with the `def ...(...)` line.'],
  [/TypeError/, () => 'Two incompatible types were combined, for example, adding a string and a number. Convert one explicitly with `int(...)` or `str(...)`.'],
  [/ValueError/, () => 'The type is right, but the actual value can’t be used here, for example, calling `int("abc")` on text that isn’t a number.'],
  [/AttributeError: '(\w+)' object has no attribute '(\w+)'/, (m) => `A \`${m[1]}\` doesn’t have a \`${m[2]}\` method or property. Check what type your variable actually holds right before this line.`],
  [/ZeroDivisionError/, () => 'Your code divided by zero. Check the edge case where a count or list length is `0`.'],
  [/IndentationError|TabError/, () => 'Python uses indentation to group code blocks. Make sure every line in the same block starts with the same number of spaces (4 spaces per level).'],
  [/SyntaxError/, () => 'Python couldn’t parse this line. Check for a missing parenthesis, quote, comma, or colon on this line or the line right above it.'],
  [/ModuleNotFoundError|ImportError/, () => 'Python couldn’t find that file or imported name. Double-check the spelling of both the module and the symbol you are importing.'],
  [/30 seconds|endless/, () => 'The code timed out after 30 seconds, usually because of an infinite loop. Make sure something inside your `while` loop moves its condition closer to stopping.'],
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
    if (!r) text('You haven’t run your code yet. Hit **Run my code** first so I can see the exact check results. You can also step through the starter code line by line with **Watch it run** below.');
    else if (!r.ok) { text(`Your last run hit an error:\n\n\`\`\`text\n${r.text.trim().split('\n').slice(-3).join('\n')}\n\`\`\`\n\n${explainError(r.text) || 'Start with the bottom line, which names the exact error, then look at the line number right above it.'}`); }
    else { const bad = r.results.filter((x) => !x.ok); if (!bad.length) text('Every check is passing! A great way to test your understanding now: what tricky edge-case input could still break this?'); else { const b = c.checks?.find((x) => x.label === bad[0].label); text(`${r.results.length - bad.length} of ${r.results.length} checks are passing. Focus on the first failing check: **${bad[0].label}**.${bad[0].why ? ` It threw \`${bad[0].why}\`. ${explainError(bad[0].why)}` : ''}`); if (b) { text(`Here is the exact check it runs:\n\n\`\`\`python\n${b.expr}\n\`\`\`\n${b.tip ? `\nHint: ${b.tip}` : ''}`); } } }
    out.push({ is: 'action', do: 'watch', label: 'Watch it run line by line' });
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
    const t = found[0], o = other(t); text(`**${t.name}.** ${t.what}`); if (t.explain) text(t.explain); if (t.example) text(`**Example.** ${t.example}`); pic(t); if (t.use) text(`**Why it matters.** ${t.use}`); if (t.prod) text(`**In production.** ${t.prod}`); if (t.not) text(`**Don’t confuse with.** ${t.not}`); if (t.heard) text(`At work you hear: *“${t.heard}”* ${t.means}`);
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
