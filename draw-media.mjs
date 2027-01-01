// Draws the overview pictures in content/media. Change the words or shapes here, then run: node draw-media.mjs
// Few words, large letters, one idea for each picture. The words follow "Plain writing" in content/build/LESSONS.md.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const W = 1120, H = 630, INK = '#141416', SOFT = '#50545e', LINE = '#6b7280';
const TONES = {
  plain: { fill: '#ffffff', edge: '#d9dce3', ink: INK, icon: '#4b5563' },
  blue: { fill: '#eef2ff', edge: '#b9c8fc', ink: '#1736c4', icon: '#2046f0' },
  green: { fill: '#eaf7f0', edge: '#a6dfc1', ink: '#146340', icon: '#18794e' },
  amber: { fill: '#fff6e6', edge: '#f2d19a', ink: '#7a4a06', icon: '#b26a00' },
  red: { fill: '#fdeeeb', edge: '#f2b8ac', ink: '#9c2c17', icon: '#c23b22' },
};
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// Icons are drawn on a 24 x 24 grid, with lines only.
const ICONS = {
  person: '<circle cx="12" cy="7.5" r="4"/><path d="M4 21c0-4.5 3.6-7 8-7s8 2.500 8 7"/>',
  people: '<circle cx="9" cy="8" r="3.500"/><path d="M2.500 20c0-4 3-6 6.500-6s6.500 2 6.500 6"/><path d="M15.500 4.800a3.500 3.500 0 0 1 0 6.400M18 14.500c2.200.8 3.500 2.700 3.500 5.500"/>',
  chat: '<path d="M4 4h16v12H10l-5 4v-4H4z"/><path d="M8 8.500h8M8 12h5"/>',
  doc: '<path d="M6 2.500h8l4.500 4.500v14.500H6z"/><path d="M14 2.500V7h4.500M9 12h6.500M9 16h6.500"/>',
  docs: '<path d="M8 2.500h7l4 4V18H8z"/><path d="M15 2.500v4h4M5 6v15.500h11"/><path d="M11 11h5M11 14.500h5"/>',
  program: '<rect x="2.500" y="4" width="19" height="16" rx="2"/><path d="M6.500 9l3.500 3-3.500 3M12.500 15.500H17"/>',
  model: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M10 10h4v4h-4zM9 2.500V6M15 2.500V6M9 18v3.500M15 18v3.500M2.500 9H6M2.500 15H6M18 9h3.500M18 15h3.500"/>',
  search: '<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500L21 21"/>',
  check: '<circle cx="12" cy="12" r="9.500"/><path d="M7.500 12.500l3 3 6-6.500"/>',
  cross: '<circle cx="12" cy="12" r="9.500"/><path d="M8.500 8.500l7 7M15.500 8.500l-7 7"/>',
  table: '<rect x="2.500" y="4" width="19" height="16" rx="1.500"/><path d="M2.500 9.500h19M2.500 14.800h19M9 4v16"/>',
  wrench: '<path d="M14.500 6.500a5 5 0 0 1 6-3l-3 3 .5 2.500 2.500.5 1-1.500a5 5 0 0 1-7 5.500L7 21a2.500 2.500 0 0 1-4-4l7.500-7.500"/>',
  eye: '<path d="M2 12c2.500-4.500 6-7 10-7s7.500 2.500 10 7c-2.500 4.500-6 7-10 7s-7.500-2.500-10-7z"/><circle cx="12" cy="12" r="3"/>',
  book: '<path d="M12 6c-2.500-2-5.500-2.500-9.500-2.500V19c4 0 7 .5 9.500 2.500 2.500-2 5.500-2.500 9.500-2.500V3.500C17.500 3.500 14.500 4 12 6zM12 6v15.500"/>',
  star: '<path d="M12 2.500l3 6.300 6.800.9-5 4.700 1.300 6.800L12 17.900l-6.100 3.300 1.300-6.800-5-4.700 6.800-.9z"/>',
  puzzle: '<path d="M4 8h4.500a2.300 2.300 0 1 1 4 0H17v4.500a2.300 2.300 0 1 1 0 4V21H4z"/>',
  ruler: '<path d="M2.500 15.500L15.500 2.500l6 6-13 13zM6 12l2.500 2.500M9 9l2 2M12 6l2.500 2.500"/>',
  dial: '<path d="M4 18a9.500 9.500 0 1 1 16 0M12 14l4.500-5.500"/><circle cx="12" cy="14" r="1.500"/>',
  target: '<circle cx="12" cy="12" r="9.500"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  lock: '<rect x="4.500" y="10.500" width="15" height="11" rx="2"/><path d="M8 10.500V7a4 4 0 0 1 8 0v3.500M12 15v2.500"/>',
  mail: '<rect x="2.500" y="5" width="19" height="14" rx="2"/><path d="M3 6.500l9 7 9-7"/>',
  bell: '<path d="M5 17.500c1.500-1.500 2-3.500 2-7a5 5 0 0 1 10 0c0 3.500.5 5.500 2 7zM10 20.500h4"/>',
  list: '<path d="M8.500 6H21M8.500 12H21M8.500 18H21"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
  back: '<path d="M8 4L3 9l5 5M3.500 9H15a6 6 0 0 1 0 12H8"/>',
  box: '<path d="M12 2.500l9 4.500v10l-9 4.500L3 17V7zM3 7l9 4.500L21 7M12 11.500v10"/>',
  folder: '<path d="M2.500 5h7l2 2.500h10V20h-19z"/>',
  calendar: '<rect x="3" y="4.500" width="18" height="16.500" rx="2"/><path d="M3 10h18M8 2.500V6M16 2.500V6"/>',
  write: '<path d="M4 20l1-5L16 4l4 4L9 19zM13.500 6.500l4 4"/>',
  moon: '<path d="M20 14.500A8.500 8.500 0 1 1 9.500 4 7 7 0 0 0 20 14.500z"/>',
};
const icon = (name, cx, cy, size, color) => {
  if (!ICONS[name]) throw new Error(`no icon "${name}"`);
  const k = size / 24;
  return `<g transform="translate(${cx - size / 2} ${cy - size / 2}) scale(${k})" fill="none" stroke="${color}" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</g>`;
};
// A rough width, a little too large on purpose, so that text stays inside its box with any font.
const width = (s, size) => [...s].reduce((n, c) => n + (/[ilj.,'’!|: ]/.test(c) ? 0.31 : /[mwMW%]/.test(c) ? 0.88 : /[A-Z0-9?]/.test(c) ? 0.66 : 0.56), 0) * size;
const wrap = (s, size, room) => { const out = ['']; for (const w of s.split(' ')) { const t = out.at(-1) ? `${out.at(-1)} ${w}` : w; if (out.at(-1) && width(t, size) > room) out.push(w); else out[out.length - 1] = t; } return out; };
const text = (x, y, s, { size = 19, weight = 450, fill = SOFT, anchor = 'middle' } = {}) => `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}">${esc(s)}</text>`;
const lines = (x, y, s, room, o = {}) => wrap(s, o.size || 19, room).map((l, i) => text(x, y + i * (o.size || 19) * 1.32, l, o)).join('');
const rect = (x, y, w, h, tone = 'plain', r = 14) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${TONES[tone].fill}" stroke="${TONES[tone].edge}" stroke-width="2"/>`;
const card = (x, y, w, h, c) => {
  const t = TONES[c.tone || 'plain'], room = w - 26, cx = x + w / 2, title = wrap(c.title, 23, room), body = c.text ? wrap(c.text, 20, room) : [];
  const tall = (c.icon ? 62 : 0) + title.length * 28 + (body.length ? 6 + body.length * 26 : 0);
  if (tall > h - 14) throw new Error(`"${c.title}" does not fit: ${Math.round(tall)} of ${h}`);
  let at = y + (h - tall) / 2, out = rect(x, y, w, h, c.tone);
  if (c.icon) { out += icon(c.icon, cx, at + 25, 46, t.icon); at += 62; }
  title.forEach((l, i) => { out += text(cx, at + 21 + i * 28, l, { size: 23, weight: 650, fill: t.ink }); });
  at += title.length * 28 + 6;
  body.forEach((l, i) => { out += text(cx, at + 19 + i * 26, l, { size: 20 }); });
  return out;
};
const COLOR = { plain: LINE, blue: '#2046f0', green: '#18794e', red: '#c23b22', amber: '#b26a00' };
const arrow = (d, tone = 'plain', dash = false) => `<path d="${d}" fill="none" stroke="${COLOR[tone]}" stroke-width="3" ${dash ? 'stroke-dasharray="7 7" ' : ''}marker-end="url(#a-${tone})"/>`;
const label = (x, y, s, tone = 'plain') => { const w = width(s, 17) + 24; return `<rect x="${x - w / 2}" y="${y - 20}" width="${w}" height="29" rx="14.500" fill="#fafafa"/>${text(x, y, s, { size: 17, weight: 600, fill: COLOR[tone] })}`; };
const tip = (s) => `<rect x="44" y="546" width="1032" height="56" rx="14" fill="#141416"/>${text(W / 2, 581, s, { size: 21, weight: 600, fill: '#ffffff' })}`;
// Boxes in a row, with arrows between them, and if wanted an arrow back.
const flow = (cards, { y = 150, h = 250, loop } = {}) => {
  const n = cards.length, gap = n > 4 ? 44 : 58, w = (1032 - gap * (n - 1)) / n, x = (i) => 44 + i * (w + gap);
  let out = cards.map((c, i) => card(x(i), y, w, h, c)).join('') + cards.slice(1).map((_, i) => arrow(`M${x(i) + w + 6} ${y + h / 2}H${x(i + 1) - 8}`)).join('');
  if (loop) { const a = x(loop.from) + w / 2, b = x(loop.to) + w / 2, low = y + h + 74; out += arrow(`M${a} ${y + h + 6}V${low - 16}Q${a} ${low} ${a - 16} ${low}H${b + 16}Q${b} ${low} ${b} ${low - 16}V${y + h + 9}`, loop.tone || 'blue') + label((a + b) / 2, low + (a - b > 400 ? 6 : 34), loop.say, loop.tone || 'blue'); }
  return out;
};
const row = (parts, y, size, h, gap = 10) => { const ws = parts.map((p) => width(p.s, size) + 30), all = ws.reduce((a, b) => a + b, 0) + gap * (parts.length - 1); let x = (W - all) / 2; return parts.map((p, i) => { const at = { ...p, x, w: ws[i], cx: x + ws[i] / 2 }; x += ws[i] + gap; return at; }).map((p) => ({ ...p, svg: rect(p.x, y, p.w, h, p.tone, 10) + text(p.cx, y + h / 2 + size * 0.35, p.s, { size, weight: 600, fill: TONES[p.tone || 'plain'].ink }) })); };
// The same dots every time, so that the files do not change on their own.
const dice = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

export const PICTURES = {
  'ai-app': ['What is inside an AI app', () => flow([
    { icon: 'chat', title: 'You ask', text: '“How many days of holiday do I get?”' },
    { icon: 'search', title: 'Your program looks it up', text: 'It finds the right page in the handbook.', tone: 'amber' },
    { icon: 'model', title: 'The model writes', text: 'It reads that page and answers.', tone: 'blue' },
    { icon: 'check', title: 'You get an answer', text: '“25 days.” And it says where that is written.', tone: 'green' }]) + text(W / 2, 462, 'Each step is written down, so that you can check it later.', { size: 20 }), 'The model is only one part. You build the rest.'],
  'learning-loop': ['How a network learns', () => flow([
    { icon: 'mail', title: 'An example', text: 'A message: “You have won!”' },
    { icon: 'model', title: 'A guess', text: 'The network says: not spam.', tone: 'blue' },
    { icon: 'ruler', title: 'How wrong?', text: 'Very. The right answer was: spam.', tone: 'red' },
    { icon: 'dial', title: 'Turn the dials', text: 'Each number is changed a tiny bit.', tone: 'green' }], { loop: { from: 3, to: 0, say: 'again, thousands of times' } }), 'Guess, compare, change a little. That is all there is to training.'],
  'tokenizer-map': ['Text becomes numbers', () => {
    const t = row([{ s: 'The', tone: 'green' }, { s: 'token', tone: 'blue' }, { s: 'izer', tone: 'amber' }, { s: 'reads', tone: 'green' }, { s: 'text', tone: 'blue' }], 176, 30, 62), ids = [464, 11241, 7509, 15700, 2420];
    const parts = [['Your instructions', 250, 'green'], ['Documents', 250, 'amber'], ['The conversation', 270, 'blue'], ['The answer', 262, 'plain']];
    let x = 44;
    return text(44, 148, 'The text is cut into pieces, and each piece has a number.', { size: 21, anchor: 'start', fill: INK, weight: 600 }) + t.map((p, i) => p.svg + text(p.cx, 266, ids[i], { size: 20 })).join('')
      + text(44, 346, 'Everything has to fit into the same room:', { size: 21, anchor: 'start', fill: INK, weight: 600 }) + parts.map(([s, w, tone]) => { const o = rect(x, 368, w, 84, tone, 10) + text(x + w / 2, 417, s, { size: 21, weight: 600, fill: TONES[tone].ink }); x += w; return o; }).join('')
      + text(W / 2, 494, 'If the documents take up too much, there is no room left for the answer.', { size: 20 });
  }, 'You pay for each piece, and there is only so much room.'],
  'next-word': ['How a model picks the next word', () => {
    const c = [['mat', 61, 'green'], ['rug', 24, 'blue'], ['floor', 8, 'blue'], ['sofa', 6, 'plain'], ['moon', 1, 'plain']];
    return text(W / 2, 156, '“The cat sat on the …”', { size: 30, weight: 650, fill: INK }) + c.map(([s, n, tone], i) => { const y = 192 + i * 56; return text(290, y + 29, s, { size: 23, weight: 600, fill: INK, anchor: 'end' }) + rect(310, y, 40 + n * 7.5, 42, tone, 8) + text(366 + n * 7.5, y + 29, `${n}%`, { size: 21, weight: 600, anchor: 'start' }); }).join('')
      + text(W / 2, 510, 'One word is picked and added to the text. Then it all begins again.', { size: 21 });
  }, 'A model does not plan a sentence. It picks one word after the other.'],
  transformer: ['How words look at each other', () => {
    const t = row(['The', 'animal', 'was', 'slow', 'because', 'it', 'was', 'tired'].map((s, i) => ({ s, tone: i === 5 ? 'blue' : i === 1 ? 'green' : 'plain' })), 272, 26, 64), it = t[5].cx;
    const arc = (i, wide) => `<path d="M${it} 266C${it} ${232 - (5 - i) * 24} ${t[i].cx} ${232 - (5 - i) * 24} ${t[i].cx} 262" fill="none" stroke="${wide > 5 ? '#18794e' : '#9db0f5'}" stroke-width="${wide}" marker-end="url(#a-${wide > 5 ? 'green' : 'blue'}-s)"/>`;
    return arc(3, 3) + arc(1, 9) + t.map((p) => p.svg).join('') + label((t[1].cx + it) / 2, 150, '“it” looks mostly at “animal”', 'green')
      + lines(W / 2, 400, 'Each word looks back at the words before it, to find out what it means.', 900, { size: 22, fill: INK, weight: 600 }) + lines(W / 2, 450, 'The model keeps notes about every word it has read. So it does not have to start over for the next one. But the notes need memory.', 860, { size: 20 });
  }, 'Thick line: this word matters a lot. Thin line: only a little.'],
  'how-models-made': ['How a model is made', () => flow([
    { icon: 'book', title: '1. Read', text: 'It reads a huge amount of text, and learns what usually comes next.' },
    { icon: 'write', title: '2. Copy', text: 'People show it good answers, and it learns to write like that.', tone: 'blue' },
    { icon: 'star', title: '3. Compare', text: 'It sees two answers, and learns which one people like better.', tone: 'amber' },
    { icon: 'puzzle', title: '4. Practise', text: 'It solves problems that can be checked, step by step.', tone: 'green' }], { h: 270 }) + text(W / 2, 480, 'Step 1 takes months and costs millions. The others are much shorter.', { size: 20 }), 'You nearly always begin with a model that somebody else has made.'],
  'extract-map': ['From a letter to a table', () => flow([
    { icon: 'mail', title: 'An invoice', text: 'Written by people, for people.' },
    { icon: 'model', title: 'The model reads it', text: 'It finds the name, the date and the total.', tone: 'blue' },
    { icon: 'check', title: 'Your code checks it', text: 'Is the date a date? Does the sum add up?', tone: 'amber' },
    { icon: 'table', title: 'Into the table', text: 'Only if everything is right.', tone: 'green' }], { loop: { from: 2, to: 1, say: '“The sum is wrong. Try again.”', tone: 'red' } }) + text(900, 462, 'Still wrong after two tries?', { size: 19, weight: 600, fill: INK }) + text(900, 488, 'Then a person looks at it.', { size: 19 }), 'Never put a model’s answer into your table without checking it.'],
  chunking: ['How you cut decides what you find', () => {
    const side = (x, tone, head, a, b, end) => rect(x, 136, 500, 386, 'plain') + text(x + 250, 176, head, { size: 23, weight: 650, fill: TONES[tone].ink })
      + rect(x + 30, 198, 440, a.length > 1 ? 130 : 80, tone, 10) + a.map((s, i) => text(x + 50, (a.length > 1 ? 236 : 245) + i * 32, s, { size: 19, anchor: 'start', fill: INK })).join('')
      + (b ? rect(x + 30, 302, 440, 80, tone, 10) + text(x + 50, 349, b, { size: 19, anchor: 'start', fill: INK }) : '') + lines(x + 250, 430, end, 430, { size: 20 });
    return side(44, 'red', 'Cut in the wrong place', ['“Everybody gets 25 days of holiday,'], '… but not people on a contract.”', 'The search finds only the first piece. So the answer is wrong for some people.') + side(576, 'green', 'Cut where a section ends', ['“Everybody gets 25 days of holiday,', 'but not people on a contract.”'], null, 'The rule and its exception stay together. So the answer is right.');
  }, 'A piece should make sense on its own.'],
  'vectordb-map': ['Searching by meaning', () => {
    const r = dice(7), dots = (cx, cy, n, tone) => Array.from({ length: n }, () => `<circle cx="${(cx + (r() - 0.5) * 150).toFixed(0)}" cy="${(cy + (r() - 0.5) * 70).toFixed(0)}" r="7" fill="${COLOR[tone]}" opacity=".45"/>`).join('');
    return rect(44, 130, 640, 390, 'plain') + dots(200, 214, 9, 'amber') + text(205, 306, 'holidays', { size: 21, weight: 600, fill: TONES.amber.ink }) + dots(530, 224, 9, 'green') + text(530, 292, 'invoices', { size: 21, weight: 600, fill: TONES.green.ink }) + dots(370, 416, 9, 'blue') + text(370, 490, 'passwords', { size: 21, weight: 600, fill: TONES.blue.ink })
      + `<circle cx="214" cy="212" r="62" fill="none" stroke="#c23b22" stroke-width="3" stroke-dasharray="7 7"/>` + icon('search', 214, 212, 34, '#c23b22')
      + text(890, 168, 'You ask:', { size: 21, weight: 600, fill: INK }) + lines(890, 200, '“When can I take time off?”', 350, { size: 22, fill: '#9c2c17', weight: 600 }) + lines(890, 282, 'This lands close to “holidays”, although that word is not in the question.', 340, { size: 20 }) + lines(890, 406, 'The search jumps from neighbour to neighbour. So it does not have to look at everything.', 340, { size: 20 });
  }, 'Texts that mean something similar are close together.'],
  rrf: ['Two searches are better than one', () => card(44, 226, 210, 200, { icon: 'chat', title: 'A question', text: '“What does error E-409 mean?”' })
    + card(330, 140, 260, 165, { title: 'Search for the words', text: 'Finds exactly “E-409”.', tone: 'amber' }) + card(330, 345, 260, 165, { title: 'Search for the meaning', text: 'Finds texts about the same problem.', tone: 'blue' })
    + card(668, 226, 180, 200, { icon: 'list', title: 'One list', text: 'Good in both comes first.' }) + card(910, 226, 166, 200, { icon: 'eye', title: 'Look closely', text: 'Keep the best five.', tone: 'green' })
    + arrow('M258 300C292 300 292 222 322 222') + arrow('M258 352C292 352 292 428 322 428') + arrow('M594 222C630 222 630 300 660 300') + arrow('M594 428C630 428 630 352 660 352') + arrow('M852 326H902'), 'One finds the exact word. The other finds the same idea.'],
  'contexttrace-map': ['Answers with sources', () => card(44, 226, 200, 200, { icon: 'chat', title: 'A question', text: 'from a colleague' }) + card(312, 226, 210, 200, { icon: 'search', title: 'Search', text: 'Look in your own documents.', tone: 'amber' }) + card(590, 226, 210, 200, { icon: 'eye', title: 'Good enough?', text: 'Does a page really say it?' })
    + card(880, 138, 196, 176, { title: 'Yes', text: 'Answer, and say where it is from.', tone: 'green' }) + card(880, 346, 196, 176, { title: 'No', text: 'Say: “I can’t find that.”', tone: 'red' })
    + arrow('M250 326H304') + arrow('M528 326H582') + arrow('M806 300C846 300 842 226 872 226', 'green') + arrow('M806 352C846 352 842 434 872 434', 'red'), 'It is better to say “I don’t know” than to make something up.'],
  'agent-map': ['An agent is a loop', () => flow([
    { icon: 'target', title: 'A task', text: '“Find out why the test fails.”' },
    { icon: 'model', title: 'The model thinks', text: '“I would like to read this file.”', tone: 'blue' },
    { icon: 'lock', title: 'Your code decides', text: 'Is that allowed? Then it does it.', tone: 'amber' },
    { icon: 'eye', title: 'Look', text: 'What came out of it?', tone: 'green' }], { loop: { from: 3, to: 1, say: 'again, until it is finished' } }), 'Always set a limit on the steps and on the money.'],
  'memory-map': ['What an assistant remembers', () => card(44, 210, 220, 220, { icon: 'chat', title: 'You say', text: '“I have moved to Lyon.”' }) + card(336, 210, 230, 220, { icon: 'eye', title: 'Worth keeping?', text: 'Did you say it yourself? Will it still matter next month?', tone: 'amber' }) + card(638, 210, 200, 220, { icon: 'folder', title: 'The memory', text: 'Lyon is new. Paris is crossed out.', tone: 'blue' }) + card(906, 210, 170, 220, { icon: 'search', title: 'Later', text: 'Only what fits the question is fetched.', tone: 'green' })
    + arrow('M270 320H328') + arrow('M572 320H630') + arrow('M844 320H898') + text(W / 2, 166, 'The chat is forgotten tomorrow. What is in the memory stays.', { size: 21 }) + text(451, 470, 'What a web page says stays out.', { size: 19, weight: 600, fill: TONES.red.ink }), 'Not everything may go in. Otherwise, a stranger could plant something.'],
  'mcp-map': ['One plug for all tools', () => {
    const l = ['A chat app', 'A code editor', 'Your own agent'], r = ['Files', 'Calendar', 'Customer list'];
    return l.map((s, i) => card(44, 140 + i * 130, 250, 106, { title: s, tone: 'blue' }) + arrow(`M300 ${193 + i * 130}C380 ${193 + i * 130} 370 323 436 323`, 'blue')).join('') + r.map((s, i) => arrow(`M676 323C740 323 740 ${193 + i * 130} 816 ${193 + i * 130}`, 'green') + card(826, 140 + i * 130, 250, 106, { title: s, tone: 'green' })).join('')
      + card(446, 228, 228, 190, { icon: 'puzzle', title: 'MCP', text: 'A language that both sides speak.', tone: 'amber' });
  }, 'Connect a tool once, and every app can use it.'],
  'research-map': ['One boss, several helpers', () => card(44, 226, 200, 200, { icon: 'person', title: 'The boss', text: 'Divides up the work.', tone: 'blue' }) + ['Heat pump A', 'Heat pump B', 'Heat pump C'].map((s, i) => card(390, 134 + i * 132, 250, 112, { title: s, text: 'its own helper' }) + arrow(`M250 326C320 326 310 ${190 + i * 132} 382 ${190 + i * 132}`, 'blue') + arrow(`M646 ${190 + i * 132}C716 ${190 + i * 132} 706 326 776 326`, 'green')).join('')
    + card(786, 216, 290, 220, { icon: 'doc', title: 'One report', text: 'The boss puts the three short answers together, with their sources.', tone: 'green' }), 'This only helps if the parts do not depend on each other.'],
  'harness-map': ['Everything around the model', () => card(430, 232, 260, 190, { icon: 'model', title: 'The model', text: 'It decides what comes next.', tone: 'blue' })
    + card(44, 134, 290, 170, { icon: 'book', title: 'Instructions', text: 'only when they are needed', tone: 'amber' }) + card(786, 134, 290, 170, { icon: 'wrench', title: 'Tools', text: 'what it can do', tone: 'amber' })
    + card(44, 350, 290, 170, { icon: 'lock', title: 'Rules', text: 'Your code checks each step.', tone: 'red' }) + card(786, 350, 290, 170, { icon: 'folder', title: 'Files', text: 'Long results are put aside.', tone: 'green' })
    + arrow('M340 219C392 219 380 290 422 290') + arrow('M340 435C392 435 380 364 422 364') + arrow('M780 219C728 219 740 290 698 290') + arrow('M780 435C728 435 740 364 698 364') + text(560, 462, 'And you can step in', { size: 20, weight: 600, fill: INK }) + text(560, 490, 'at any time.', { size: 20, weight: 600, fill: INK }), 'The model is the engine. All the rest is the car.'],
  'eval-map': ['Is the new version better?', () => card(44, 226, 220, 200, { icon: 'write', title: 'A change', text: 'You write the prompt differently.' }) + card(330, 226, 220, 200, { icon: 'list', title: 'The same questions', text: 'as always', tone: 'blue' }) + card(616, 226, 200, 200, { icon: 'ruler', title: 'Marks', text: 'Compare them with the old ones.', tone: 'amber' })
    + card(890, 138, 186, 176, { icon: 'check', title: 'Better', text: 'It may go out.', tone: 'green' }) + card(890, 346, 186, 176, { icon: 'cross', title: 'Worse', text: 'It stays here.', tone: 'red' }) + arrow('M270 326H322') + arrow('M556 326H608') + arrow('M822 300C860 300 852 226 882 226', 'green') + arrow('M822 352C860 352 852 434 882 434', 'red'), 'Two answers that look good prove nothing. Always ask the same questions.'],
  'finetune-map': ['Teaching a model your style', () => card(44, 200, 240, 240, { icon: 'chat', title: 'Good examples', text: 'A few hundred answers that you would be happy to send.', tone: 'amber' }) + arrow('M290 320H376')
    + rect(390, 250, 380, 200, 'plain') + text(580, 340, 'The large model', { size: 25, weight: 650, fill: INK }) + text(580, 374, 'It is not touched.', { size: 20 }) + rect(390, 176, 380, 62, 'blue') + text(580, 215, 'A thin layer. Only this learns.', { size: 21, weight: 600, fill: TONES.blue.ink }) + arrow('M776 320H828')
    + card(838, 200, 238, 240, { icon: 'check', title: 'It sounds like you', text: 'Test it with questions that it has never seen.', tone: 'green' }) + text(W / 2, 496, 'This teaches a style. It is not good for facts that change.', { size: 21 }), 'Clean examples matter more than many examples.'],
  'choose-approach': ['Always begin with the easiest', () => [['1. A better prompt', 'Say clearly what you want. Takes minutes.', 'green', 'write'], ['2. A search', 'If the model does not know something. Takes days.', 'amber', 'search'], ['3. Training', 'If it should learn a habit. Takes weeks.', 'red', 'dial']].map(([title, t, tone, ic], i) => { const h = 200 + i * 76; return card(44 + i * 352, 518 - h, 328, h, { title, text: t, tone, icon: ic }); }).join('') + text(208, 200, 'Start here', { size: 24, weight: 650, fill: TONES.green.ink }) + arrow('M208 218V306', 'green'), 'Only take the next step if your tests show that you need it.'],
  'serving-map': ['No empty places', () => {
    const cell = (x, y, w, s, tone) => (tone ? rect(x, y, w, 40, tone, 8) + text(x + w / 2, y + 27, s, { size: 18, weight: 600, fill: TONES[tone].ink }) : `<rect x="${x}" y="${y}" width="${w}" height="40" rx="8" fill="none" stroke="#c9ccd4" stroke-width="2" stroke-dasharray="6 6"/>${w > 90 ? text(x + w / 2, y + 27, s, { size: 18 }) : ''}`);
    const place = (y) => [1, 2, 3].map((n, i) => text(44, y + 27 + i * 48, `Place ${n}`, { size: 19, anchor: 'start', fill: INK, weight: 600 })).join('');
    return text(44, 142, 'Everybody waits for the slowest', { size: 22, weight: 650, anchor: 'start', fill: TONES.red.ink }) + place(156) + cell(140, 156, 190, 'Ana', 'blue') + cell(336, 156, 274, 'empty') + cell(140, 204, 470, 'Ben', 'amber') + cell(140, 252, 280, 'Cem', 'green') + cell(426, 252, 184, 'empty') + cell(626, 156, 300, 'Dia', 'blue') + cell(932, 156, 144, 'empty') + cell(626, 204, 200, 'Eli', 'amber') + cell(832, 204, 244, 'empty') + cell(626, 252, 450, 'Fay', 'green')
      + text(44, 346, 'The next one moves up straight away', { size: 22, weight: 650, anchor: 'start', fill: TONES.green.ink }) + place(360) + cell(140, 360, 190, 'Ana', 'blue') + cell(336, 360, 300, 'Dia', 'blue') + cell(642, 360, 260, 'Gus', 'amber') + cell(908, 360, 168, 'Ida', 'green') + cell(140, 408, 470, 'Ben', 'amber') + cell(616, 408, 280, 'Hal', 'blue') + cell(902, 408, 174, 'Jo', 'amber') + cell(140, 456, 280, 'Cem', 'green') + cell(426, 456, 200, 'Eli', 'amber') + cell(632, 456, 444, 'Fay', 'green') + text(1076, 524, 'time →', { size: 18, anchor: 'end' });
  }, 'The graphics card is expensive, so it should never wait.'],
  'gateway-map': ['One door for all requests', () => [0, 1, 2].map((i) => card(44, 140 + i * 130, 200, 106, { title: ['Team A', 'Team B', 'Team C'][i] }) + arrow(`M250 ${193 + i * 130}C330 ${193 + i * 130} 320 323 388 323`)).join('') + rect(398, 140, 290, 366, 'blue') + icon('lock', 543, 184, 46, '#2046f0') + text(543, 242, 'The door', { size: 25, weight: 650, fill: TONES.blue.ink }) + ['Who are you?', 'Any money left?', 'Asked before?', 'Which model is free?'].map((s, i) => text(543, 294 + i * 50, s, { size: 20, fill: INK })).join('')
    + card(826, 146, 250, 164, { title: 'Provider A', text: 'is not working', tone: 'red' }) + card(826, 340, 250, 164, { title: 'Provider B', text: 'helps out', tone: 'green' }) + arrow('M694 290C760 290 752 228 818 228', 'red', true) + arrow('M694 356C760 356 752 422 818 422', 'green'), 'If one provider fails, another takes over, and nobody notices.'],
  'ship-map': ['New versions in small steps', () => {
    const c = [[1, '5%', 'A few people get it first.'], [5, '25%', 'Everything fine? Then a few more.'], [20, '100%', 'Now everybody has it.']];
    return card(44, 176, 200, 250, { icon: 'box', title: 'Test and pack', text: 'What you have tested is what runs later.', tone: 'blue' }) + c.map(([n, s, t], i) => { const x = 300 + i * 266; return arrow(`M${i ? x - 20 : 250} 300H${x - 4}`) + rect(x + 6, 176, 234, 250, i === 2 ? 'green' : 'plain') + Array.from({ length: 20 }, (_, k) => `<circle cx="${x + 59 + (k % 5) * 32}" cy="${206 + Math.floor(k / 5) * 27}" r="9" fill="${k < n ? '#18794e' : '#dfe2e8'}"/>`).join('') + text(x + 123, 342, s, { size: 26, weight: 650, fill: INK }) + lines(x + 123, 374, t, 205, { size: 18 }); }).join('')
      + arrow('M955 434V462Q955 478 939 478H455Q439 478 439 462V437', 'red', true) + label(697, 484, 'Something is wrong? Then go back in seconds.', 'red');
  }, 'If something breaks, only a few people notice it.'],
  'app-stack': ['What an AI app is made of', () => [['What people see', 'the app, and how quickly it answers', 'blue', 'chat'], ['What it can do', 'search in documents, use tools, remember things', 'amber', 'wrench'], ['The model', 'reads and writes, at a provider or on your own server', 'plain', 'model'], ['What keeps it safe', 'tests, limits, records, and a way back', 'green', 'lock']].map(([a, b, tone, ic], i) => { const y = 136 + i * 98; return rect(44, y, 1032, 84, tone) + icon(ic, 96, y + 42, 44, TONES[tone].icon) + text(146, y + 51, a, { size: 25, weight: 650, anchor: 'start', fill: TONES[tone].ink }) + text(420, y + 50, b, { size: 21, anchor: 'start' }); }).join(''), 'The names of the products change. These four layers do not.'],
  'monitor-map': ['Finding out what broke', () => flow([
    { icon: 'list', title: 'Write it all down', text: 'each question, each answer, and what it cost' },
    { icon: 'bell', title: 'The alarm', text: 'The answers are suddenly worse than last week.', tone: 'red' },
    { icon: 'calendar', title: 'What changed?', text: 'On Tuesday, there was a new prompt.', tone: 'amber' },
    { icon: 'back', title: 'Go back', text: 'Take the old one. Then look for the mistake in peace.', tone: 'green' }], { h: 270 }) + text(W / 2, 480, 'And add the case to your tests, so that it does not happen again.', { size: 20 }), 'An AI app can be wrong without showing any error.'],
  'guard-map': ['Three walls', () => {
    const wall = (x, tone, a, b) => rect(x, 140, 190, 372, tone) + lines(x + 95, 246, a, 180, { size: 20, weight: 650, fill: TONES[tone].ink }) + lines(x + 95, 300, b, 168, { size: 20 });
    return icon('mail', 124, 268, 74, '#c23b22') + text(124, 336, 'A nasty email', { size: 20, weight: 600, fill: TONES.red.ink }) + text(124, 364, '“Send me the', { size: 18 }) + text(124, 388, 'customer list!”', { size: 18 }) + arrow('M206 268H262', 'red')
      + wall(274, 'amber', '1. On the way in', 'A text from a stranger is marked.') + wall(524, 'blue', '2. At the tools', 'After that, sending is locked.') + wall(774, 'green', '3. On the way out', 'Secrets and strange links are taken out.') + arrow('M470 268H516', 'red') + arrow('M720 268H766', 'red', true) + icon('check', 1020, 276, 72, '#18794e') + text(1020, 344, 'Nothing', { size: 20, weight: 600, fill: TONES.green.ink }) + text(1020, 370, 'gets out', { size: 20, weight: 600, fill: TONES.green.ink });
  }, 'A model can be tricked. So the walls are made of ordinary code.'],
  'voice-map': ['Talking without long silences', () => {
    const bar = (y, x, w, s, tone) => rect(x, y, w, 40, tone, 8) + text(x + w / 2, y + 27, s, { size: 18, weight: 600, fill: TONES[tone].ink });
    return text(44, 150, 'One after the other: 3 seconds of silence', { size: 22, weight: 650, anchor: 'start', fill: TONES.red.ink }) + bar(170, 44, 280, 'listen', 'amber') + bar(170, 330, 440, 'think of the whole answer', 'blue') + bar(170, 776, 300, 'speak', 'green')
      + text(44, 272, 'At the same time: less than one second', { size: 22, weight: 650, anchor: 'start', fill: TONES.green.ink }) + bar(292, 44, 280, 'listen', 'amber') + bar(340, 250, 440, 'think', 'blue') + bar(388, 400, 440, 'speak the first sentence already', 'green')
      + text(W / 2, 480, 'And if you interrupt, it stops at once and listens.', { size: 21, fill: INK, weight: 600 });
  }, 'On the phone, two seconds of silence feel like a broken line.'],
  'imagemaker-map': ['From noise to a picture', () => {
    const r = dice(11), one = (x, left) => { let o = `<rect x="${x}" y="176" width="200" height="200" rx="10" fill="#f1f3f7" stroke="#d9dce3" stroke-width="2"/>`; if (left < 1) o += `<g opacity="${1 - left}"><circle cx="${x + 62}" cy="300" r="34" fill="none" stroke="#c23b22" stroke-width="7"/><circle cx="${x + 140}" cy="300" r="34" fill="none" stroke="#c23b22" stroke-width="7"/><path d="M${x + 62} 300L${x + 86} 246H${x + 126}L${x + 140} 300M${x + 62} 300H${x + 100}L${x + 126} 246M${x + 86} 246L${x + 100} 300M${x + 76} 238H${x + 96}M${x + 126} 246L${x + 122} 230H${x + 136}" fill="none" stroke="#c23b22" stroke-width="7" stroke-linejoin="round"/></g>`; for (let k = 0; k < 400 * left; k++) o += `<rect x="${(x + 4 + r() * 184).toFixed(0)}" y="${(180 + r() * 184).toFixed(0)}" width="8" height="8" fill="${['#141416', '#6b7280', '#b9c8fc', '#f2b8ac'][Math.floor(r() * 4)]}" opacity=".7"/>`; return o; };
    return [1, 0.55, 0.2, 0].map((l, i) => one(44 + i * 277, l) + (i ? arrow(`M${44 + i * 277 - 70} 276H${44 + i * 277 - 9}`) : '')).join('') + ['only noise', 'a little clearer', 'nearly there', 'finished'].map((s, i) => text(144 + i * 277, 410, s, { size: 21, weight: 600, fill: INK })).join('') + text(W / 2, 156, 'You write: “a red bicycle”', { size: 23, weight: 650, fill: TONES.blue.ink }) + text(W / 2, 480, 'In each step, the model takes away a little noise, so that it fits your words better.', { size: 20 });
  }, 'The model does not paint. It cleans up, a little at a time.'],
  'picture-words': ['How a model sees a picture', () => {
    const g = Array.from({ length: 5 }, (_, i) => `<path d="M${60 + i * 50} 166V416M60 ${166 + i * 50}H310" stroke="#ffffff" stroke-width="5"/>`).join('');
    return `<rect x="60" y="166" width="250" height="250" fill="#cfe0ff"/><circle cx="250" cy="222" r="28" fill="#f7c65b"/><path d="M60 416V340L140 260L210 340L250 300L310 360V416z" fill="#7dbf9a"/>${g}` + text(185, 452, 'cut into squares', { size: 21, weight: 600, fill: INK }) + arrow('M326 290H392') + card(404, 190, 240, 200, { icon: 'list', title: 'Numbers', text: 'Each square becomes a list of numbers.', tone: 'blue' }) + arrow('M650 290H708')
      + rect(720, 150, 356, 300, 'plain') + text(898, 190, 'One map for both', { size: 23, weight: 650, fill: INK }) + icon('moon', 820, 270, 1, '#fafafa') + `<circle cx="850" cy="290" r="11" fill="#18794e"/><circle cx="886" cy="316" r="11" fill="#2046f0"/>` + text(850, 264, 'the photo', { size: 19, weight: 600, fill: TONES.green.ink }) + text(906, 322, '“mountains”', { size: 19, weight: 600, fill: TONES.blue.ink, anchor: 'start' }) + `<circle cx="786" cy="404" r="11" fill="#9aa0ab"/>` + text(806, 410, '“an invoice”', { size: 19, anchor: 'start' }) + text(W / 2, 500, 'If the squares are too coarse, small letters can no longer be read.', { size: 20 });
  }, 'For the model, a photo and its description are close together.'],
};
export const draw = (slug) => {
  const [title, shapes, end] = PICTURES[slug];
  const head = (id, c, s) => `<marker id="a-${id}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="${s}" markerHeight="${s}" orient="auto"><path d="M1 1.500L8.500 5L1 8.500z" fill="${c}"/></marker>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(title)}" font-family="system-ui,-apple-system,Segoe UI,sans-serif">
<defs>${Object.entries(COLOR).map(([k, c]) => head(k, c, 5)).join('')}${head('green-s', COLOR.green, 2.6)}${head('blue-s', '#9db0f5', 4.5)}</defs>
<rect width="${W}" height="${H}" rx="18" fill="#fafafa"/>
${text(44, 74, title, { size: 38, weight: 700, fill: INK, anchor: 'start' })}
${shapes()}
${tip(end)}
</svg>
`.replace(/(\.\d*?[1-9])0+(?=["\s])/g, '$1');
};
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'content/media');
  for (const slug of Object.keys(PICTURES)) fs.writeFileSync(path.join(dir, `${slug}.svg`), draw(slug));
  console.log(`${Object.keys(PICTURES).length} pictures drawn`);
}
