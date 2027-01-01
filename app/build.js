// The builds: many projects, each growing step by step, and a page that reacts to them.
import { h, icon, esc, store, copy, download, zip, bumpActivity, activityMap, activityStats, glide, stack, copyLabel } from '/util.js';
import { editor, highlight, md, mdInline, renderPage, grade, safe, setTermLinker, errorLineFrom } from '/render.js';
import { run, stop, isBusy } from '/run.js';
import { parseStep, refs, signatures, parseBookMap } from '/steps.js';
import { parsePictures, picture, mediaCard } from '/pictures.js';
import { labs } from '/labs.js';
import { explainer } from '/explain.js';
import { watcher } from '/watch.js';
import { deck, cardsOf, termsOf, teaser, further, boxOf, nextDaysFor } from '/practice.js';
import { books, shareOut, termQuote, mappedQuote, sectionsOf, sectionItem, quoteBox, parseRefs } from '/book.js';

export const P = await (await fetch('/api/project')).json();
export const terms = new Map(P.terms.map((t) => [t.slug, t]));
let M, body, dock, openTutor, steps, builds;
// ---------- drawings, and where they belong ----------
export const pictures = parsePictures(P.pictures);
export const places = { home: [], project: {}, step: {}, term: {}, chapter: {} };
for (const l of P.places.split(/\r?\n/)) { const m = l.match(/^(\w+)(?: (.*?))?: (.+)$/); if (!m) continue; const names = m[3].split(' '); if (m[1] === 'home') places.home = names; else places[m[1]][m[2]] = names; }
export const drawing = (name, compact) => (pictures.has(name) ? picture(pictures.get(name), { rich: richInline, compact, media: P.media?.[name] || null }) : explainer(name));
const CHAPTER_MEDIA = {
  // Foundations
  'the-job': { slug: 'ai-app', title: 'How a modern AI application fits together', caption: 'The layers an AI engineer builds and operates: prompts, retrieval, tools, guardrails, evaluation, and observability.' },
  'python-and-services': { slug: 'ship-map', title: 'Services, containers, and production AI rollout', caption: 'Reliable AI features stand on standard backend engineering: health probes, safe migrations, canary rollouts, and tenant isolation.' },
  'maths-you-use': { slug: 'learning-loop', title: 'Vectors, dot products, loss, and gradients', caption: 'Linear algebra and derivatives power every forward pass, loss computation, and gradient update.' },
  'machine-learning': { slug: 'learning-loop', title: 'Training, loss, and overfitting', caption: 'Models improve by minimizing loss on training data while checking generalization on held-out validation splits.' },
  'neural-networks': { slug: 'learning-loop', title: 'Neural network forward pass, loss, and backpropagation', caption: 'Inputs flow forward through layers to a prediction; loss gradients flow backward via the chain rule to update every weight.' },
  tokens: { slug: 'tokenizer-map', title: 'Tokens & context window budget', caption: 'Text breaks into subword token IDs and shares one fixed context window with instructions, retrieved docs, history, and the answer.' },
  transformers: { slug: 'transformer', title: 'Attention & KV cache', caption: 'In a causal decoder, each token attends only to earlier positions. Caching past keys and values avoids recomputing the whole prefix for every new word.' },
  'how-models-are-made': { slug: 'how-models-made', title: 'How foundation models are made', caption: 'Pretraining builds world knowledge; SFT, preference tuning (DPO/RLHF), and verifiable-reward RL turn raw predictors into capable assistants.' },
  sampling: { slug: 'next-word', title: 'How a language model picks its next token', caption: 'Logits are scaled by temperature, turned into probabilities by softmax, and pruned by top-p before sampling.' },

  // Working with models
  'model-apis': { slug: 'extract-map', title: 'Calling models reliably with schemas & retries', caption: 'Constrained decoding, strict schema validation, and bounded repair loops prevent malformed outputs from breaking downstream code.' },
  'choosing-a-model': { slug: 'finetune-map', title: 'Choosing between prompting, RAG, and fine-tuning', caption: 'Start with prompting, add RAG for live or private knowledge, and fine-tune only when speed, cost, or narrow style hits a ceiling.' },
  prompting: { slug: 'next-word', title: 'How prompts steer next-token probabilities', caption: 'Clear instructions, examples, and low temperature sharpen the token distribution toward reliable answers.' },
  'structured-output': { slug: 'extract-map', title: 'Structured output, validation, and bounded repair', caption: 'Grammar-constrained JSON guarantees valid syntax; Pydantic/Zod validation and repair loops enforce real business rules.' },
  'context-engineering': { slug: 'tokenizer-map', title: 'One shared context window budget', caption: 'Keep stable instructions and tools at the front so prompt caching works, and budget room for retrieved text, history, and the answer.' },
  multimodal: { slug: 'imagemaker-map', title: 'Multimodal vision, audio, and cross-modal embeddings', caption: 'Vision encoders convert image patches into tokens and shared embeddings alongside text.' },
  'image-generation': { slug: 'imagemaker-map', title: 'Diffusion generation & cross-modal understanding', caption: 'Diffusion models iteratively denoise random latents guided by text prompts, then decode to pixels with provenance metadata.' },
  landscape: { slug: 'ship-map', title: 'The modern AI engineering stack', caption: 'How model APIs, retrieval databases, agent frameworks, eval suites, and serving engines fit into one production stack.' },

  // Retrieval
  embeddings: { slug: 'vectordb-map', title: 'Ingestion, chunking, embeddings, and HNSW vector search', caption: 'Chunking with metadata feeds an embedding model whose normalized vectors power fast nearest-neighbor lookup.' },
  chunking: { slug: 'vectordb-map', title: 'Chunking & metadata before vector indexing', caption: 'Good chunk boundaries and attached tenant/heading metadata determine retrieval quality long before the LLM runs.' },
  'vector-databases': { slug: 'vectordb-map', title: 'Inside HNSW vector indexes and metadata filtering', caption: 'Layered HNSW graphs find nearest neighbors in O(log n) while pre-filtering protects multi-tenant accuracy.' },
  'hybrid-and-reranking': { slug: 'rrf', title: 'Hybrid search (BM25 + Vectors), RRF fusion, and reranking', caption: 'Combine exact keyword search with semantic vectors via Reciprocal Rank Fusion, then score top candidates with a cross-encoder.' },
  rag: { slug: 'contexttrace-map', title: 'How RAG works: grounded answers vs abstention', caption: 'Hybrid search and reranking feed an evidence check. Strong matches produce cited answers; weak matches abstain instead of hallucinating.' },
  'advanced-retrieval': { slug: 'rrf', title: 'Two-stage retrieval, fusion, and precision reranking', caption: 'Fast recall widens the candidate net; cross-encoder reranking and abstention gates protect final answer faithfulness.' },

  // Agents
  'tool-use': { slug: 'agent-map', title: 'Tool calling inside a bounded agent loop', caption: 'Models emit structured tool arguments; your runtime validates schemas, enforces permissions, executes safely, and returns observations.' },
  'agent-loop': { slug: 'agent-map', title: 'The ReAct agent loop (Reason → Act → Observe)', caption: 'A bounded loop alternates model reasoning and verified tool execution while compacting context and capping spend.' },
  memory: { slug: 'memory-map', title: 'Agent memory architecture and poisoning defense', caption: 'Separate short-term working context from semantic, episodic, and procedural stores, and sanitize every write.' },
  mcp: { slug: 'mcp-map', title: 'Model Context Protocol (MCP) architecture', caption: 'Hosts and clients talk JSON-RPC to local stdio and remote OAuth MCP servers while pinning tool schemas against rug-pull edits.' },
  orchestration: { slug: 'research-map', title: 'Multi-agent orchestration and durable execution', caption: 'An orchestrator fans out isolated parallel workers, checkpoints state for safe crash replay, and verifies claims before synthesis.' },
  'coding-agents': { slug: 'agent-map', title: 'How coding agents plan, edit, test, and recover', caption: 'Coding agents run tight edit-test-observe loops with sandboxed shell permissions and automatic context compaction.' },
  harness: { slug: 'harness-map', title: 'The agent harness', caption: 'The model decides the next move; the harness brings skills, tools on demand, code-enforced hooks, file offloading, and human steering.' },

  // Evaluation
  evaluation: { slug: 'eval-map', title: 'Evaluation pipeline and CI eval gates', caption: 'Run every prompt or model change against a golden set with deterministic graders and calibrated judges before shipping.' },
  'retrieval-evaluation': { slug: 'eval-map', title: 'Evaluating retrieval recall, ranking, and end-to-end RAG', caption: 'Separate retrieval metrics (Recall@k, MRR) from generation faithfulness across domain slices.' },
  'llm-judges': { slug: 'eval-map', title: 'Calibrating LLM-as-a-Judge against human labels', caption: 'Pair deterministic code checks with rubric judges calibrated to human agreement (Cohen’s kappa) to prevent drift and bias.' },
  'agents-and-experiments': { slug: 'monitor-map', title: 'Evaluating agents and testing live traffic in shadow mode', caption: 'Combine offline trajectory evals with async shadow testing and slice monitoring on live traffic.' },

  // Adapting models
  datasets: { slug: 'how-models-made', title: 'Where curated datasets power post-training', caption: 'Clean, deduplicated SFT demonstrations and preference pairs drive far bigger gains than raw dataset size.' },
  'fine-tuning': { slug: 'finetune-map', title: 'LoRA fine-tuning and when to adapt weights', caption: 'Freeze base weights and train tiny low-rank adapter matrices (A × B) once prompting and RAG hit a speed, cost, or style ceiling.' },
  'distillation-and-preferences': { slug: 'how-models-made', title: 'Distillation, DPO preference tuning, and reasoning RL', caption: 'Distill frontier traces into compact models and align outputs using preferred-vs-rejected preference pairs.' },

  // Serving models
  inference: { slug: 'transformer', title: 'Prefill, decode, and why the KV cache grows GPU memory', caption: 'Reading the prompt happens once; generating each new token reuses cached keys and values at the cost of linear GPU memory growth.' },
  'self-hosting': { slug: 'gateway-map', title: 'Routing between self-hosted vLLM and hosted APIs', caption: 'Combine self-hosted open models for high-volume tasks with frontier API fallbacks behind a unified gateway.' },
  'cost-and-latency': { slug: 'gateway-map', title: 'Cutting AI cost and latency with caching and model routing', caption: 'Prompt caches, semantic caching, and complexity routing slash token burn and p95 latency.' },
  'inference-at-scale': { slug: 'serving-map', title: 'Continuous batching vs static batching', caption: 'Static batching leaves GPU seats idle waiting for the slowest reply; continuous batching refills each seat the moment a request finishes.' },

  // Production
  architecture: { slug: 'gateway-map', title: 'Architecture of a production LLM gateway and AI service', caption: 'Auth, token buckets, caching, routing, circuit breakers, and multi-provider failover protect product apps.' },
  reliability: { slug: 'gateway-map', title: 'Reliability: retries, backoff, circuit breakers, and fallbacks', caption: 'Isolate provider outages with circuit breakers, jittered retries, idempotency keys, and secondary fallbacks.' },
  observability: { slug: 'monitor-map', title: 'Observability traces, drift detection, and shadow mode', caption: 'Trace every prompt, retrieval, and tool span to catch silent quality regressions, cost spikes, and latency drift.' },
  security: { slug: 'guard-map', title: 'AI security defense-in-depth and breaking the Lethal Trifecta', caption: 'Tag untrusted inputs with taint, enforce least-privilege tool policies in code, and scrub exfiltration channels.' },
  'privacy-and-governance': { slug: 'guard-map', title: 'PII redaction, data governance, and audit trails', caption: 'Redact sensitive fields before external API calls, enforce tenant boundaries, and maintain complete deletion maps.' },
  deployment: { slug: 'ship-map', title: 'LLMOps deployment: eval gates, canary waves, and instant rollback', caption: 'Ship model and prompt changes through automated eval gates and progressive canary rollouts.' },
  'ai-ux': { slug: 'voice-map', title: 'Designing low-latency streaming and voice UX', caption: 'Stream early tokens, keep end-to-end latency tight, and let users interrupt or steer mid-response.' },
  incidents: { slug: 'monitor-map', title: 'Detecting silent AI incidents and isolating the culprit', caption: 'Use traces, drift alerts, and binary-search bisecting across prompts, models, and indexes, then add every bug to the Golden Set.' },
  responsible: { slug: 'guard-map', title: 'Safety guardrails, moderation, and accountability', caption: 'Layer input/output checks, red-teaming, and immutable audit logs around high-impact AI actions.' },
  'with-customers': { slug: 'ship-map', title: 'Shipping multi-tenant AI safely to real customers', caption: 'Isolate tenants, enforce entitlements and quotas, and roll out changes gradually with clear SLOs.' },
  career: { slug: 'ship-map', title: 'The full AI engineering landscape you are building toward', caption: 'From foundations and RAG to agents, evals, serving, and production operations.' },
};
export const chapterMedia = (slug) => {
  const spec = CHAPTER_MEDIA[slug], m = spec && P.media?.[spec.slug];
  return m ? mediaCard({ title: spec.title, caption: spec.caption, image: m.image, video: m.video }) : null;
};
const drawings = (names = []) => names.map((n) => drawing(n));
const link = (s) => `#/s/${s.slug}`;
export const isBuilt = (s) => Boolean(store.get().built[s.slug]);
export function setup(ctx) {
  ({ M, body, dock, openTutor } = ctx);
  steps = M.steps;
  builds = M.builds.map((b) => ({ ...b, steps: steps.filter((s) => s.project === b.slug) }));
}
const projectOf = (s) => builds.find((b) => b.slug === s.project);
const stagesOf = (b) => [...new Set(b.steps.map((s) => s.stage || ''))].map((name) => ({ name, steps: b.steps.filter((s) => (s.stage || '') === name) }));
const openIn = (b) => b.steps.find((s) => !isBuilt(s));
const doneIn = (b) => b.steps.filter(isBuilt).length;
// The step you were on, else the next one in that project, else the first open one anywhere.
export const nextStep = () => { const last = steps.find((s) => s.slug === store.get().lastStep); return (last && (isBuilt(last) ? openIn(projectOf(last)) : last)) || steps.find((s) => !isBuilt(s)); };

// ---------- running your project ----------
// Your finished files, and the book's finished version of any file you have not built yet.
function files(project, over = {}) {
  const p = P.projects[project], out = { ...P.lib, ...p.lib, ...p.solutions };
  for (const s of steps.filter((x) => x.project === project)) { const b = store.get().built[s.slug]; if (b) out[s.file] = b.code; }
  return { ...out, ...over };
}
let line = Promise.resolve();
export function runProject(code, opts = {}) {
  const job = line.then(async () => { while (isBusy()) await new Promise((r) => setTimeout(r, 40)); return opts.skip?.() ? null : run(code, { ...opts, files: files(opts.project, opts.over) }); });
  line = job.catch(() => {});
  return job;
}

// ---------- terms ----------
const inline = (t) => t && (/[A-Z0-9]/.test(t.name.slice(1)) ? t.name : t.name.toLowerCase());
export const linkTerms = (s) => s.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, slug, text) => { const t = terms.get(slug); return `<button class="term" data-term="${esc(slug)}">${esc(text || inline(t) || slug)}</button>`; });
const plainTerms = (s) => s.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, slug, t) => t || inline(terms.get(slug)) || slug);
setTermLinker(linkTerms, plainTerms);
// Example code in a lesson is coloured, and what it prints is labelled so nobody takes it for code.
const paintCode = (html) => html.replace(/<pre><code class="language-(python|output)">([\s\S]*?)<\/code><\/pre>/g, (_, lang, code) => (lang === 'output'
  ? `<pre class="code printed" aria-label="What it prints"><code>${code}</code></pre>`
  : `<pre class="code" aria-label="Example"><code>${highlight(code.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&'), 'python')}</code></pre>`));
const rich = (s) => paintCode(md(linkTerms(s)));
export const richInline = (s) => mdInline(linkTerms(s));
const TERM_GROUPS = [
  { id: 'foundations', label: 'Model Foundations & Architecture', short: 'Foundations', desc: 'How language models work under the hood: tokens, neural nets, transformers, attention, sampling, and pretraining.' },
  { id: 'prompting', label: 'Prompting, Context & Multimodal', short: 'Prompting & Voice', desc: 'Shaping model behavior with instructions, context windows, structured output, reasoning, images, and audio.' },
  { id: 'rag', label: 'Search, Embeddings & RAG', short: 'Search & RAG', desc: 'Turning documents into vectors, retrieving the right passages, reranking, grounding answers, and preventing hallucinations.' },
  { id: 'agents', label: 'Agents, Tools & Orchestration', short: 'Agents & Tools', desc: 'Connecting models to tools, MCP servers, memory, harnesses, multi-step workflows, and human approvals.' },
  { id: 'eval', label: 'Evaluation & Quality', short: 'Evaluation', desc: 'Measuring whether changes actually help: golden sets, LLM judges, retrieval metrics, calibration, and drift.' },
  { id: 'training', label: 'Fine-Tuning & Adaptation', short: 'Fine-Tuning', desc: 'Adapting weights with SFT, LoRA, DPO, distillation, and clean datasets when prompting is not enough.' },
  { id: 'serving', label: 'Inference, Speed & Serving', short: 'Inference & Speed', desc: 'Running models fast and affordably: KV caches, quantization, FlashAttention, batching, latency, and routing.' },
  { id: 'security', label: 'Security, Safety & Governance', short: 'Security & Safety', desc: 'Defending against prompt injection, data exfiltration, poisoned memory, unsafe tool calls, and access bugs.' },
  { id: 'reliability', label: 'Reliability & Distributed Systems', short: 'Reliability', desc: 'Keeping AI services upright under real traffic: idempotency, retries, queues, circuit breakers, and rate limits.' },
  { id: 'ops', label: 'Shipping, Operations & Product', short: 'Shipping & Ops', desc: 'Deploying safely and running production systems: canaries, rollbacks, SLOs, migrations, and runbooks.' },
];
const GROUP_MAP = new Map(TERM_GROUPS.map((g) => [g.id, g]));
const groupOf = (t) => GROUP_MAP.get(t.group) || GROUP_MAP.get(t.kind === 'ops' ? 'ops' : t.kind === 'software' ? 'reliability' : 'foundations');
// ---------- your own book, where it helps ----------
export function bookTopic(s) {
  const slugs = [...new Set([...P.projects[s.project].parts[s.slug].terms, ...findTerms(`${s.title}. ${s.gives}. ${s.prod || ''}`).found])], deep = (s.deep || '').split('|').map((d) => d.trim().split('#'));
  return { names: slugs.flatMap((n) => [terms.get(n).name, ...terms.get(n).also]), topic: deep.map(([, head]) => head || '').join(' '), query: `${s.title} ${s.gives}`, refs: deep.flatMap(([slug]) => parseRefs(M.chapters.find((c) => c.slug === slug)?.book)) };
}
export const bookMap = parseBookMap(P.bookMap);
const later = (make) => { const spot = h('div'); make().then((el) => { if (el) spot.replaceWith(el); else spot.remove(); }).catch(() => spot.remove()); return spot; };
const stepQuote = (s) => later(async () => {
  const list = projectOf(s).steps, used = new Set(); let q = null;
  // Earlier lessons choose first, so no passage comes twice in a project.
  for (const x of list) { const e = bookMap.steps[x.slug]; if (e) { const y = await mappedQuote(e, used); if (x === s) q = y; } if (x === s) break; }
  q ||= (await books()).length ? (await shareOut(list.map((x) => [x.slug, bookTopic(x)]))).get(s.slug) : null;
  return q && quoteBox(q);
});
const projectReading = (b) => later(async () => {
  if (!(await books()).length) return h('p', { class: 'muted' }, 'Reading “AI Engineering” by Chip Huyen? ', h('a', { href: '#/library' }, 'Add your copy'), ' and its matching sections appear in the lessons.');
  const list = await sectionsOf(b.steps, bookMap);
  return list.length > 0 && h('section', { class: 'readlist' }, h('h2', {}, 'Read along in your book'), h('p', { class: 'muted' }, 'The sections of AI Engineering behind this project, in the order you need them.'), h('ul', {}, list.map((s) => sectionItem(s))));
});
// From the book to the code: every section that has a lesson, by chapter.
const CHAPTERS = ['', 'Building AI applications', 'Understanding foundation models', 'Evaluation methodology', 'Evaluate AI systems', 'Prompt engineering', 'RAG and agents', 'Finetuning', 'Dataset engineering', 'Inference optimization', 'Architecture and user feedback'];
export const bookIndex = () => later(async () => {
  const list = await sectionsOf(steps, bookMap), byCh = new Map();
  for (const s of list) { const [ch] = s.label.split(' › '); byCh.set(ch, [...(byCh.get(ch) || []), s]); }
  const order = [...byCh].sort((x, y) => parseInt(x[0].slice(8)) - parseInt(y[0].slice(8)));
  return list.length > 0 && h('section', { class: 'readlist wide' }, h('h2', {}, 'From the book to your code'), h('p', { class: 'muted' }, 'Just read a chapter? Here is what you can build from it.'), h('div', { class: 'chs' }, order.map(([ch, ss]) => h('details', {}, h('summary', {}, `${ch}: ${CHAPTERS[ch.slice(8)]}`, h('small', {}, ` ${ss.reduce((n, s) => n + s.steps.length, 0)} lessons`)), h('ul', {}, ss.sort((x, y) => x.book.passages.indexOf(x.docs[0]) - y.book.passages.indexOf(y.docs[0])).map((s) => sectionItem(s, s.label.split(' › ').slice(1).join(': '))))))));
});
function chaptersForTerm(t) {
  if (!M?.chapters?.length) return [];
  const needles = [t.name, t.slug.replace(/-/g, ' '), ...(t.also || [])]
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s.length >= 3);
  const scored = [];
  for (const c of M.chapters) {
    const title = (c.title || '').toLowerCase();
    const meta = `${c.terms || ''} ${c.summary || ''}`.toLowerCase();
    let score = 0;
    for (const n of needles) {
      const re = new RegExp(`(?<![\\w-])${n.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\$&')}(?:s|es)?(?![\\w-])`, 'i');
      if (re.test(title)) score += 4;
      else if (re.test(meta)) score += 2;
    }
    if (score > 0) scored.push({ c, score });
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, 3).map((x) => x.c);
}
export function termCard(t, { from, plain } = {}) {
  store.save((s) => {
    const first = !s.met?.[t.slug];
    (s.met ??= {})[t.slug] ??= Date.now();
    if (first) bumpActivity(s, 'terms');
    if (!s.cards[`term:${t.slug}`]) s.cards[`term:${t.slug}`] = { box: 0, due: Date.now() + 864e5 };
  });
  const where = t.steps.map((slug) => steps.find((s) => s.slug === slug)).filter((s) => s && s.slug !== from);
  const chs = chaptersForTerm(t);
  const grp = groupOf(t);
  const row = (label, text) => text && [h('dt', {}, label), h('dd', { html: richInline(text) })];
  return h('div', { class: 'termcard' },
    h('div', { class: 'tc-top' },
      h('span', { class: 'tc-domain' }, grp.label),
      t.also?.length > 0 && h('span', { class: 'tc-also' }, `Also: ${t.also.slice(0, 3).join(', ')}`)),
    h('h2', {}, t.name),
    h('p', { class: 'def', html: richInline(t.what) }),
    t.explain && h('div', { class: 'tc-explain' },
      h('span', { class: 'tc-sec-lbl' }, 'How it works (in plain English)'),
      h('p', { html: richInline(t.explain) })),
    t.example && h('div', { class: 'tc-example' },
      h('span', { class: 'tc-sec-lbl' }, 'Concrete example'),
      h('p', { html: richInline(t.example) })),
    !plain && (places.term[t.slug] || []).map((n) => drawing(n, true)),
    !plain && later(async () => { const q = await termQuote(t, bookMap); return q && quoteBox(q); }),
    h('dl', {}, row('Why it matters', t.use), row('In production & what blows up', t.prod), row('Where you build it', t.here), row('Don’t confuse with', t.not)),
    t.heard && h('div', { class: 'heard' }, h('p', { class: 'say-it' }, `“${t.heard}”`), h('p', { html: `<b>Meaning:</b> ${richInline(t.means)}` })),
    (chs.length > 0 || where.length > 0) && h('div', { class: 'tc-links' },
      chs.length > 0 && h('p', { class: 'muted' }, 'Full explanation in Theory: ', chs.map((c, i) => [i ? ', ' : '', h('a', { href: `#/c/${c.slug}` }, c.title)])),
      where.length > 0 && h('p', { class: 'muted' }, 'Build it hands-on: ', where.slice(0, 3).map((s, i) => [i ? ', ' : '', h('a', { href: link(s) }, s.title), ` (${projectOf(s).title})`] ))));
}
document.addEventListener('click', (e) => { const b = e.target.closest('[data-term]'); if (b) { const t = terms.get(b.dataset.term); if (t) { document.querySelector('dialog.checkpoint[open]')?.close(); dock.show(termCard(t, { from: location.hash.split('/')[2] }), t.name); } } });
// Finds every known term in a piece of text, longest names first.
let matcher;
export function findTerms(text) {
  matcher ??= (() => { const names = new Map(); for (const t of P.terms) for (const n of [t.name, ...t.also]) names.set(n.toLowerCase(), t.slug); const list = [...names.keys()].sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')); return { names, re: new RegExp(`(?<![\\w-])(${list.join('|')})(?:s|es)?(?![\\w-])`, 'gi') }; })();
  const found = [];
  let html = '', at = 0;
  for (const m of text.matchAll(matcher.re)) {
    const slug = matcher.names.get(m[1].toLowerCase());
    html += esc(text.slice(at, m.index)) + `<button class="term" data-term="${slug}">${esc(m[0])}</button>`; at = m.index + m[0].length;
    if (!found.includes(slug)) found.push(slug);
  }
  return { html: html + esc(text.slice(at)), found };
}
export function termsPage(main, slug, hubTabs = null) {
  const out = h('div', { class: 'decoded', 'aria-live': 'polite' });
  const box = h('textarea', { id: 'msg', rows: '3', oninput: () => decode() });
  box.value = 'We saw a retry storm after the rollback, p95 doubled, and the abstention rate went up. Is the reranker behind the feature flag idempotent?';
  const decode = () => { const { html, found } = findTerms(box.value); out.replaceChildren(h('p', { class: 'said', html }), h('dl', {}, found.map((s) => { const t = terms.get(s); return [h('dt', {}, h('button', { class: 'term', 'data-term': s }, t.name)), h('dd', { html: mdInline(linkTerms(t.what)) })]; }))); if (!found.length) out.append(h('p', { class: 'muted' }, 'No terms from the list in there yet.')); };
  const list = h('div', { class: 'termlist' });
  const tabs = h('div', { class: 'tg-tabs', role: 'tablist', 'aria-label': 'Filter terms by topic' });
  const q = h('input', { type: 'search', id: 'find', placeholder: 'Search 262 terms (transformer, RAG, latency…)', oninput: () => draw() });
  let activeGroup = 'all';
  const counts = new Map(TERM_GROUPS.map((g) => [g.id, 0]));
  for (const t of P.terms) { const id = groupOf(t).id; counts.set(id, (counts.get(id) || 0) + 1); }

  const drawTabs = () => {
    const pill = (id, label, n) => h('button', {
      type: 'button', role: 'tab', 'aria-selected': String(activeGroup === id),
      class: `wb-tab${activeGroup === id ? ' on' : ''}`,
      onclick: () => { activeGroup = id; drawTabs(); draw(); },
    }, label, h('span', { class: 'tg-cnt' }, `${n}`));
    tabs.replaceChildren(
      pill('all', 'All topics', P.terms.length),
      ...TERM_GROUPS.filter((g) => (counts.get(g.id) || 0) > 0).map((g) => pill(g.id, g.short, counts.get(g.id))),
    );
  };

  const renderCard = (t, met) => {
    const hasPic = Boolean((places.term[t.slug] || []).length);
    return h('button', {
      type: 'button',
      class: `tcard-mini${met[t.slug] ? ' met' : ''}`,
      'data-term': t.slug,
    },
      h('div', { class: 'tcard-head' },
        h('b', {}, t.name),
        h('span', { class: 'tcard-badges' },
          hasPic && h('span', { class: 'tcard-tag diag' }, icon('diagram'), 'Diagram'),
          met[t.slug] && h('span', { class: 'tcard-tag ok' }, icon('check'), 'Met'))),
      h('p', { class: 'tcard-def' }, plainTerms(t.what)));
  };

  const draw = () => {
    const w = q.value.trim().toLowerCase(), met = store.get().met || {};
    const hit = (t) => !w || [t.name, ...t.also, t.what, t.explain || '', t.example || ''].some((s) => s.toLowerCase().includes(w));
    const chHits = w.length >= 2 ? (M?.chapters || []).filter((c) => `${c.title} ${c.summary} ${c.terms || ''} ${c.part || ''}`.toLowerCase().includes(w)).slice(0, 5) : [];
    const sections = [];
    if (chHits.length) {
      sections.push(h('section', { class: 'term-theory-hits' },
        h('h2', {}, 'Full explanations in Theory'),
        h('div', { class: 'chips' }, chHits.map((c) => h('a', { class: 'chip theory-chip', href: `#/c/${c.slug}` }, c.title, h('small', {}, ` · ${c.part}`))))));
    }
    const groupsToShow = activeGroup === 'all' ? TERM_GROUPS : TERM_GROUPS.filter((g) => g.id === activeGroup);
    groupsToShow.forEach((g, idx) => {
      const ts = P.terms.filter((t) => groupOf(t).id === g.id && hit(t)).sort((a, b) => a.name.localeCompare(b.name));
      if (!ts.length) return;
      const grid = h('div', { class: 'tcard-grid' }, ts.map((t) => renderCard(t, met)));
      const metInGroup = ts.filter((t) => met[t.slug]).length;
      const meta = metInGroup ? `${metInGroup}/${ts.length} met` : `${ts.length} term${ts.length === 1 ? '' : 's'}`;
      if (activeGroup !== 'all' || w.length > 0) {
        sections.push(h('section', { class: 'tg-sec open-sec' },
          h('div', { class: 'tg-sec-head' },
            h('div', {}, h('h2', {}, g.label), h('p', { class: 'muted' }, g.desc)),
            h('span', { class: 'tg-stat' }, meta)),
          grid));
      } else {
        sections.push(h('details', { class: 'tg-sec', open: idx === 0 },
          h('summary', { class: 'tg-sec-head' },
            h('div', {}, h('h2', {}, g.label), h('p', { class: 'muted' }, g.desc)),
            h('span', { class: 'tg-stat' }, meta)),
          grid));
      }
    });
    list.replaceChildren(...sections);
    if (!list.children.length) list.append(h('p', { class: 'muted' }, 'Nothing matches that. Try ', h('a', { href: '#/theory' }, 'Theory'), ' or press Ctrl+K to search everything.'));
  };
  decode(); drawTabs(); draw();
  const metTotal = P.terms.filter((t) => (store.get().met || {})[t.slug]).length;
  main.replaceChildren(h('div', { class: 'home hub-page terms-page' },
    h('header', { class: 'hub-head' },
      h('div', {},
        h('h1', {}, 'Theory'),
        h('p', { class: 'muted' }, `Beginner-friendly explanations, examples, and production trade-offs for ${P.terms.length} concepts across ${TERM_GROUPS.length} domains.${metTotal ? ` ${metTotal} explored.` : ''}`)),
      hubTabs),
    h('div', { class: 'terms-controls' },
      h('div', { class: 'row find' }, h('label', { for: 'find', class: 'sr' }, `Search ${P.terms.length} terms`), q),
      tabs),
    list,
    h('details', { class: 'bn-arch decoder-wrap' },
      h('summary', {}, 'Jargon decoder: paste a Slack message, job post, or doc snippet'),
      h('div', { class: 'decoder' }, box, out))));
  const t = terms.get(slug);
  if (t) dock.show(termCard(t), t.name); else dock.clear();
}

// ---------- drawing what a demo shows ----------
const TONE = { good: 'good', bad: 'bad' };
export function drawBlocks(json) {
  const cap = (b) => b.title && h('p', { class: 'cap' }, b.title);
  return JSON.parse(json).map((b) => {
    if (b.kind === 'bars') return h('div', {}, cap(b), h('div', { class: 'bars' }, b.rows.flatMap(([n, v, t, tone]) => [h('span', { class: 'name' }, n), h('span', { class: 'track' }, h('i', { class: TONE[tone] || '', style: `width:${v * 100}%` })), h('span', { class: 'val' }, t)])));
    if (b.kind === 'table') return h('div', { class: 'scroll', tabindex: '0' }, cap(b), h('table', {}, h('thead', {}, h('tr', {}, b.head.map((c) => h('th', {}, c)))), h('tbody', {}, b.rows.map((r) => h('tr', {}, r.map((c) => h('td', {}, c)))))));
    if (b.kind === 'figures') return h('dl', { class: 'figures' }, b.rows.map(([k, v, tone]) => h('div', { class: TONE[tone] || '' }, h('dt', {}, k), h('dd', {}, v))));
    if (b.kind === 'say') return h('p', { class: `say ${TONE[b.tone] ? `verdict ${b.tone === 'good' ? 'fine' : 'bad'}` : ''}`, html: linkTerms(safe(b.text)).replace(/^<p>|<\/p>\s*$/g, '') });
    if (b.kind === 'chunks') return h('div', {}, cap(b), h('ol', { class: 'pieces' }, b.items.map((c) => h('li', { class: TONE[c.tone] || '' }, h('span', {}, c.text), c.tag && h('small', {}, c.tag)))));
    if (b.kind === 'message') return h('div', { class: `msg ${TONE[b.tone] || ''}` }, h('b', {}, b.who), h('span', {}, b.text));
    if (b.kind === 'lanes') { const lanes = [...new Set(b.items.map((i) => i.lane))]; return h('div', { class: 'lanes' }, cap(b), lanes.map((l) => h('div', { class: 'lane' }, h('b', {}, l), h('div', {}, b.items.filter((i) => i.lane === l).map((i) => h('span', { class: TONE[i.tone] || '', style: `left:${(i.from / b.end) * 100}%;width:${((i.to - i.from) / b.end) * 100}%`, title: i.text }, i.text)))))); }
    if (b.kind === 'tokens') return h('div', {}, cap(b), h('div', { class: 'tokens' }, b.items.map((t, i) => h('span', { class: 'abcd'[i % 4] }, t))));
    if (b.kind === 'grid') return h('div', { class: 'scroll', tabindex: '0' }, cap(b), h('table', { class: 'heat' }, h('thead', {}, h('tr', {}, h('th', {}), b.cols.map((c) => h('th', {}, c)))), h('tbody', {}, b.rows.map((r, i) => h('tr', {}, h('th', {}, b.names[i]), r.map((v) => h('td', { style: `--v:${Math.round(Math.max(0, Math.min(1, v)) * 100)}%` }, v.toFixed(2))))))));
    if (b.kind === 'curve') { const all = b.lines.flatMap(([, ys]) => ys), top = Math.max(...all, 1e-9), low = Math.min(0, ...all), n = Math.max(...b.lines.map(([, ys]) => ys.length)); return h('div', {}, cap(b), h('div', { html: `<svg viewBox="-34 -8 348 138" class="curve" role="img" aria-label="${esc(b.title)}"><path d="M0 0V110H300" class="axis"/><text x="-4" y="6" text-anchor="end">${+top.toFixed(2)}</text><text x="-4" y="110" text-anchor="end">${+low.toFixed(2)}</text><text x="300" y="126" text-anchor="end">${esc(b.x)}</text>${b.lines.map(([, ys], i) => `<polyline class="v${'ab'[i % 2]}" points="${ys.map((y, k) => `${(k / Math.max(1, n - 1)) * 300},${110 - ((y - low) / (top - low)) * 110}`).join(' ')}"/>`).join('')}</svg>` }), b.lines.length > 1 && h('p', { class: 'key' }, b.lines.map(([name], i) => h('span', { class: 'ab'[i % 2] }, name)))); }
    if (b.kind === 'vectors') return h('div', { html: `<svg viewBox="-112 -112 224 128" class="plot" role="img" aria-label="Arrows from one point"><path d="M-108 0H108M0 -108V8" class="axis"/>${b.items.map(([n, x, y], i) => `<path d="M0 0L${x * 50} ${-y * 50}" class="v${'ab'[i % 2]}"/><circle cx="${x * 50}" cy="${-y * 50}" r="4" class="d${'ab'[i % 2]}"/><text x="${x * 50 + 7}" y="${-y * 50 - 5}">${esc(n)}</text>`).join('')}</svg>` });
    return null;
  });
}

function play(b, state) {
  const values = Object.fromEntries(b.controls.map((c) => [c.name, c.value]));
  const out = h('div', { class: 'result', 'aria-live': 'polite' }, h('p', { class: 'muted' }, 'Starting Python… (updates live as you adjust the controls)'));
  let turn = 0, timer;
  const go = async () => {
    const mine = ++turn, over = state.file ? { [state.file]: state.code() } : {};
    const code = `import json as _j\nglobals().update(_j.loads(${JSON.stringify(JSON.stringify(values))}))\n${b.code}`;
    const r = await runProject(code, { project: state.project, over, view: true, skip: () => mine !== turn || !out.isConnected });
    if (!r || mine !== turn) return;
    if (r.ok) out.replaceChildren(...drawBlocks(r.shown).filter(Boolean), state.passed() ? '' : h('p', { class: 'muted' }, `This runs on your unfinished ${state.file}. Fix it, and compare.`));
    else { const last = r.text.trim().split('\n').pop(); out.replaceChildren(h('p', { class: 'say' }, state.passed() ? 'This demo stopped: ' : `This runs on your ${state.file}, which is not finished yet: `, h('code', {}, last))); }
  };
  const field = (c) => {
    const id = `${b.key || ""}${b.title}-${c.name}`.replace(/\W+/g, '-');
    const set = (v) => { values[c.name] = v; clearTimeout(timer); timer = setTimeout(go, c.type === 'text' ? 250 : 60); };
    if (c.type === 'check') return h('label', { class: 'tick' }, h('input', { type: 'checkbox', checked: c.value, onchange: (e) => set(e.target.checked) }), c.label);
    if (c.type === 'range') { const o = h('output', { for: id }, c.value); return h('div', { class: 'ctl' }, h('label', { for: id }, c.label, o), h('input', { type: 'range', id, min: String(c.min), max: String(c.max), step: String(c.step), value: String(c.value), oninput: (e) => { o.textContent = e.target.value; set(Number(e.target.value)); } })); }
    if (c.type === 'pick') return h('fieldset', { class: 'ctl seg pick' }, h('legend', {}, c.label), h('div', {}, c.opts.map(([v, name]) => h('label', {}, h('input', { type: 'radio', name: id, checked: v === c.value, onchange: () => set(v) }), h('span', {}, name)))));
    if (c.type === 'select') return h('fieldset', { class: 'ctl seg' }, h('legend', {}, c.label), h('div', {}, c.list.map((v) => h('label', {}, h('input', { type: 'radio', name: id, value: v, checked: v === c.value, onchange: () => set(v) }), h('span', {}, v)))));
    return h('div', { class: 'ctl wide' }, h('label', { for: id }, c.label), h('input', { type: 'text', id, value: c.value, oninput: (e) => set(e.target.value) }));
  };
  state.plays.push(go);
  return h('section', { class: 'lab', 'aria-label': b.title }, h('h3', {}, b.title), b.look && h('p', { class: 'look', html: richInline(b.look) }), b.controls.length > 0 && h('div', { class: 'controls' }, b.controls.map(field)), out);
}

// ---------- choices that answer back ----------
// The order of the options never gives the answer away, and stays the same between visits.
const mark = (s) => [...s].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
export function choices(b, id, prompt, onPick) {
  if (id) b = { ...b, options: [...b.options].sort((x, y) => mark(x.text) - mark(y.text)) };
  const reply = h('p', { class: 'reply', role: 'status' });
  const buttons = b.options.map((o) => h('button', { class: 'option', html: mdInline(plainTerms(o.text)), onclick: () => pick(o) }));
  const pick = (o, quiet) => {
    buttons.forEach((x, i) => x.classList.toggle('picked', b.options[i] === o)); buttons.forEach((x, i) => { x.classList.toggle('right', b.options[i] === o && o.right); x.classList.toggle('wrong', b.options[i] === o && !o.right); });
    reply.innerHTML = richInline(o.reply);
    if (!quiet) { if (id) store.save((s) => { if (!s.guesses[id]) bumpActivity(s, 'quizzes'); s.guesses[id] = o.text; }); onPick?.(o); }
  };
  const before = id && b.options.find((o) => o.text === store.get().guesses[id]);
  if (before) pick(before, true);
  return h('div', { class: 'choices' }, prompt, h('div', { class: 'options' }, buttons), reply);
}

// ---------- step checkpoint dialog (brain teaser + key terms flashcards) ----------
function openStepCheckpoint(s, next, home) {
  const stepCards = cardsOf(s), t = teaser(s);
  if (!stepCards.length && !t) return;
  const dlg = h('dialog', { class: 'checkpoint', 'aria-label': `Step review: ${s.title}`, onclick: (e) => { if (e.target === dlg) dlg.close(); } });
  const bodyEl = h('div', { class: 'cp-body' });
  const tabs = [];
  if (t) tabs.push(['teaser', '1. Brain teaser']);
  if (stepCards.length) tabs.push(['cards', `${t ? '2. ' : ''}Flashcards (${stepCards.length})`]);
  let active = tabs[0][0], deckEl = null;
  const tabBtns = new Map();
  const renderTab = (which) => {
    active = which;
    for (const [k, btn] of tabBtns) { btn.classList.toggle('on', k === active); btn.setAttribute('aria-selected', String(k === active)); }
    if (active === 'teaser') bodyEl.replaceChildren(t);
    else { deckEl ??= deck(stepCards, { title: 'Key terms from this step', say: 'The terms you just used. Cards you miss return in Review tomorrow.' }); bodyEl.replaceChildren(deckEl); }
  };
  const tabBar = tabs.length > 1 && h('div', { class: 'cp-tabs', role: 'tablist' }, tabs.map(([k, lbl]) => {
    const b = h('button', { type: 'button', role: 'tab', class: 'cp-tab', onclick: () => renderTab(k) }, lbl);
    tabBtns.set(k, b); return b;
  }));
  dlg.replaceChildren(...[
    h('div', { class: 'cp-head' },
      h('div', {}, h('span', { class: 'fc-kind' }, 'Step check-in'), h('h2', {}, s.title)),
      h('button', { class: 'quiet', type: 'button', onclick: () => dlg.close() }, 'Close')),
    tabBar, bodyEl,
    h('div', { class: 'cp-foot' },
      h('span', { class: 'muted' }, 'Everything you rate updates your spaced-repetition schedule.'),
      next
        ? h('button', { class: 'primary', type: 'button', onclick: () => { dlg.close(); location.hash = link(next); } }, `Next: ${next.title}`, icon('right', 'end'))
        : h('button', { class: 'primary', type: 'button', onclick: () => { dlg.close(); location.hash = `${home}/scratch`; } }, 'Rebuild from scratch', icon('right', 'end')))].filter(Boolean));
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  renderTab(active);
  dlg.showModal();
}

// ---------- universal full-codebase explorer (all 32 projects) ----------
function codebaseExplorer(b, hereFile = null, { compact = false } = {}) {
  const g = graph(b), given = Object.keys(P.projects[b.slug].lib);
  let selected = hereFile || b.steps[0]?.file || given[0];
  const treeHost = h('aside', { class: 'cb-tree', 'aria-label': 'Project files' });
  const viewHost = h('div', { class: 'cb-viewer' });
  const select = (file) => {
    selected = file;
    drawTree();
    drawViewer();
  };
  const lineCount = (f) => {
    const t = files(b.slug)[f] || '';
    return t ? t.trimEnd().split('\n').length : 0;
  };
  const fileBtn = (f) => {
    const s = stepFor(b, f), yours = s && isBuilt(s);
    const dotCls = !s ? 'sup' : yours ? 'ok' : f === hereFile ? 'now' : 'ref';
    return h('button', {
      type: 'button',
      class: `cb-file${f === selected ? ' on' : ''}`,
      'aria-current': f === selected ? 'true' : null,
      onclick: () => select(f),
    },
      h('span', { class: `cb-dot ${dotCls}`, 'aria-hidden': 'true' }),
      h('span', { class: 'cb-fname' }, f),
      h('span', { class: 'cb-lines' }, `${lineCount(f)}L`));
  };
  const drawTree = () => {
    const groups = stagesOf(b).map((st) => {
      const fs = [...new Set(st.steps.map((s) => s.file))];
      return h('section', { class: st.steps.some((s) => s.file === selected) ? 'now' : '' },
        st.name && h('h3', {}, st.name),
        h('div', { class: 'cb-list' }, fs.map(fileBtn)));
    });
    if (given.length > 0) {
      groups.push(h('section', {}, h('h3', {}, 'Support modules'), h('div', { class: 'cb-list' }, given.map(fileBtn))));
    }
    treeHost.replaceChildren(...groups);
  };
  const drawViewer = () => {
    const f = selected;
    if (!f) { viewHost.replaceChildren(); return; }
    const s = stepFor(b, f), yours = s && isBuilt(s), text = (files(b.slug)[f] || '').trimEnd();
    const lines = text ? text.split('\n') : [''];
    const deps = (label, fs) => fs?.length > 0 && h('span', { class: 'cb-dep' },
      h('small', {}, label),
      ...fs.map((x) => h('button', { type: 'button', class: 'fname', onclick: () => select(x) }, x)));
    const copyBtn = h('button', { type: 'button', class: 'quiet cb-copy', onclick: () => copy(text, copyBtn) }, copyLabel('Copy'));
    const gutter = h('div', { class: 'cb-gutter', 'aria-hidden': 'true' }, lines.map((_, i) => h('span', {}, `${i + 1}`)));
    const codeBlock = h('div', { class: 'cb-codewrap' },
      gutter,
      h('pre', { class: 'code', tabindex: '0' }, h('code', { html: highlight(text, 'python') })));
    const statusTxt = !s ? 'Support module' : yours ? 'Built by you' : f === hereFile ? 'Editing now' : 'Reference code';
    const isSpoiler = Boolean(hereFile && f === hereFile && s && !yours);
    viewHost.replaceChildren(...[
      h('div', { class: 'cb-head' },
        h('div', { class: 'cb-head-l' },
          h('b', { class: 'file' }, f),
          h('span', { class: `cb-status${yours ? ' ok' : ''}` }, statusTxt),
          h('span', { class: 'cb-meta-lines' }, `${lines.length} lines`)),
        h('div', { class: 'row cb-head-r' },
          copyBtn,
          s && f !== hereFile && h('a', { class: 'primary cb-open', href: link(s) }, yours ? 'Revisit step' : 'Open in workbench'))),
      s && h('p', { class: 'muted cb-gives' }, s.gives),
      (g.uses[f]?.length || g.usedBy[f]?.length) && h('div', { class: 'cb-deps' }, ...[deps('Uses', g.uses[f]), deps('Used by', g.usedBy[f])].filter(Boolean)),
      isSpoiler
        ? h('details', { class: 'cb-peek' }, h('summary', {}, 'This is your active step. Expand to see the reference solution'), codeBlock)
        : codeBlock,
    ].filter(Boolean));
  };
  drawTree();
  drawViewer();
  return { el: h('div', { class: `cb-explorer${compact ? ' compact' : ''}` }, treeHost, viewHost), select, refresh() { drawTree(); drawViewer(); } };
}

// ---------- freeCodeCamp-style right IDE pane (editor, line tip, run bar, live test checklist) ----------
function workbenchIDE(b, s, state, { onPass, onInspectFile, onCheckpoint, hasCheckpoint, onStatusBadge }) {
  const pr = projectOf(s), g = graph(pr), uses = g.uses[s.file] || [], by = g.usedBy[s.file] || [];
  const ed = editor(state.code(), 'python', s.file);
  const note = h('div', { class: 'wb-linetip', 'aria-live': 'polite', hidden: true }), gutter = h('div', { class: 'gutter' }), band = h('i', { class: 'band', hidden: true });
  ed.surface.append(band, gutter);
  let shown = null;
  const lines = () => ed.value.split('\n');
  const notesAt = (i, all = lines()) => i < 0 ? [] : b.notes.filter((n) => all.findIndex((l) => l.includes(n.find)) === i);
  const show = (i) => {
    const ns = notesAt(i), n = ns.map((x) => x.find).join();
    band.hidden = !n;
    if (!n) return;
    band.style.top = `calc(.85rem + ${i} * 1.44rem)`;
    gutter.querySelectorAll('button').forEach((x) => x.classList.toggle('on', Number(x.dataset.i) === i));
    note.hidden = false;
    if (n !== shown) { shown = n; note.innerHTML = `<span class="wb-tip-lbl">Line ${i + 1}</span>` + ns.map((x) => rich(x.text)).join(''); }
  };
  const first = () => {
    marks();
    const idx = lines().findIndex((_, i) => notesAt(i).length);
    if (idx >= 0) show(idx);
    else { note.hidden = true; shown = null; }
  };
  const marks = () => {
    const all = lines();
    gutter.replaceChildren(...all.map((_, i) => {
      const n = notesAt(i, all).map((x) => x.find).join();
      return n && h('button', { type: 'button', 'data-i': i, style: `top:calc(.85rem + ${i} * 1.44rem)`, 'aria-label': `Explain line ${i + 1}`, class: n === shown ? 'on' : '', onclick: () => { const at = lines().slice(0, i).join('\n').length + (i ? 1 : 0); ed.area.focus({ preventScroll: true }); ed.area.setSelectionRange(at, at); show(i); } });
    }).filter(Boolean));
  };
  const follow = () => show(ed.area.value.slice(0, ed.area.selectionStart).split('\n').length - 1);
  for (const ev of ['keyup', 'click', 'focus']) ed.area.addEventListener(ev, follow);
  ed.area.addEventListener('input', () => { state.draft = ed.value; store.save((st) => { st.drafts[s.slug] = ed.value; }); marks(); tell('edited'); });

  const out = h('div', { class: 'wb-out', role: 'log', 'aria-label': 'Test output' });
  const status = h('span', { class: 'muted wb-status', role: 'status' });
  const extra = h('div', { class: 'wb-drawer', hidden: true });
  const stage = h('div', { class: 'wb-watch', hidden: true });
  const runLabel = stack({ idle: [icon('play'), 'Run tests'], busy: [icon('stop'), 'Stop'], passed: [icon('play'), 'Run again'] });
  const runBtn = h('button', { class: 'primary run-btn', type: 'button', 'data-run': true }, runLabel);
  const nextBtn = h('button', { class: 'quiet wb-next', type: 'button', onclick: () => onPass.next() }, onPass.nextLabel || 'Next step', icon('right', 'end'));
  const consoleBox = h('div', { class: 'wb-console' }, stage, out);
  let mode, fails = 0;

  const showPendingSpecs = () => {
    const built = isBuilt(s) && store.get().built[s.slug]?.code === ed.value;
    onStatusBadge?.(built ? `✓ ${b.checks.length}/${b.checks.length}` : `${b.checks.length} tests`, built ? 'pass' : 'idle');
    out.replaceChildren(
      h('div', { class: `out-banner ${built ? 'pass' : 'idle'}` },
        h('b', {}, built ? `All ${b.checks.length} checks passed` : `Checks (${b.checks.length})`),
        h('small', {}, built ? 'Saved' : 'Click Run tests to verify')),
      h('ul', { class: 'checks' }, b.checks.map((c) => h('li', { class: built ? 'pass' : 'pending' }, h('b', {}, icon(built ? 'check' : 'circle'), built ? 'Pass' : 'Pending'), ' ', c.label))));
  };

  const tell = (m) => {
    mode = m;
    runLabel.show(m === 'busy' || m === 'passed' ? m : 'idle');
    runBtn.classList.toggle('busy', m === 'busy');
    runBtn.dataset.mode = m;
    nextBtn.classList.toggle('primary', m === 'passed');
    nextBtn.classList.toggle('quiet', m !== 'passed');
  };

  const go = async () => {
    if (mode === 'busy') { stop(); return; }
    closeFilm(false);
    ed.clearError();
    tell('busy');
    const t0 = performance.now();
    const banner = h('div', { class: 'out-banner busy' }, h('i', { class: 'out-dot', 'aria-hidden': 'true' }), h('span', {}, 'Starting Python runtime…'));
    const stream = h('div', { class: 'out-stream' });
    out.replaceChildren(banner, stream);
    status.textContent = 'Running…';
    onStatusBadge?.('Running…', 'busy');
    consoleBox.scrollIntoView({ block: 'nearest' });

    const code = ed.value;
    const r = await runProject(code, {
      project: s.project,
      over: { [s.file]: code },
      checks: b.checks,
      helpers: b.helpers,
      onLine: (k, t) => stream.append(h('div', { class: k }, t || ' ')),
      onState: (t) => {
        status.textContent = t;
        banner.lastChild.textContent = t.startsWith('Starting') ? 'Starting Python runtime… (first run takes a few seconds)' : t;
      },
    });
    const ms = Math.max(1, Math.round(performance.now() - t0));
    const timing = ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${ms} ms`;
    status.textContent = '';
    state.last = r;
    if (!r.ok) {
      const ln = errorLineFrom(r.text);
      ed.setErrorLine(ln);
      banner.className = 'out-banner fail';
      banner.replaceChildren(h('b', {}, ln ? `Error on line ${ln}` : 'Runtime error'), h('small', {}, timing));
      stream.append(h('div', { class: 'err' }, r.text));
      fails++; tell('failed');
      onStatusBadge?.('Error', 'fail');
    } else {
      const passedCount = r.results.filter((c) => c.ok).length, ok = passedCount === r.results.length;
      banner.className = `out-banner ${ok ? 'pass' : 'fail'}`;
      banner.replaceChildren(
        h('b', {}, ok ? `All ${passedCount} checks passed` : `${passedCount} of ${r.results.length} checks passed`),
        h('small', {}, timing));
      status.textContent = `${passedCount}/${r.results.length}`;
      onStatusBadge?.(ok ? `✓ ${passedCount}/${r.results.length}` : `${passedCount}/${r.results.length}`, ok ? 'pass' : 'fail');
      out.append(
        h('ul', { class: 'checks' }, r.results.map((c, i) => h('li', { class: c.ok ? 'pass' : 'fail' }, h('b', {}, icon(c.ok ? 'check' : 'x'), c.ok ? 'Pass' : 'Not yet'), ' ', c.label, c.why && h('code', {}, c.why), !c.ok && b.checks[i].tip && h('span', { class: 'tip', html: mdInline(b.checks[i].tip) })))));
      if (ok) {
        clearTimeout(helpTimer);
        const firstPass = !isBuilt(s);
        store.save((st) => { st.built[s.slug] = { code, at: Date.now() }; bumpActivity(st, 'lessons'); });
        out.append(h('div', { class: 'gain wb-gain' },
          h('div', {}, h('b', {}, firstPass ? 'Built! ' : 'All checks pass. '), s.gives, '.'),
          h('div', { class: 'row' },
            hasCheckpoint && h('button', { class: 'quiet', type: 'button', onclick: onCheckpoint }, 'Quick check & flashcards'),
            h('button', { class: 'primary', type: 'button', onclick: () => onPass.next() }, onPass.nextLabel || 'Next step', icon('right', 'end')))));
        tell('passed'); onPass.passed(firstPass);
      } else { fails++; tell('failed'); }
    }
    help.hidden = mode === 'passed' || fails < 2;
    consoleBox.scrollIntoView({ block: 'nearest' });
    state.plays.forEach((f) => f());
  };
  runBtn.addEventListener('click', go);

  const copyBtn = h('button', { class: 'quiet', type: 'button', onclick: () => copy(ed.value, copyBtn) }, copyLabel('Copy', true));
  const hintBtn = h('button', { class: 'quiet', type: 'button', onclick: () => {
    if (!extra.hidden && extra.dataset.kind === 'hint') { extra.hidden = true; return; }
    extra.dataset.kind = 'hint'; extra.hidden = false;
    extra.replaceChildren(h('div', { class: 'wb-drawer-head' }, h('b', {}, 'Hint'), h('button', { class: 'quiet', type: 'button', onclick: () => { extra.hidden = true; } }, 'Hide')), h('div', { class: 'pad', html: md(b.hint) }));
  } }, icon('hint'), 'Hint');
  const answerBtn = h('button', { class: 'quiet', type: 'button', onclick: () => {
    if (!extra.hidden && extra.dataset.kind === 'sol') { extra.hidden = true; return; }
    extra.dataset.kind = 'sol'; extra.hidden = false;
    const use = h('button', { class: 'primary', type: 'button', onclick: () => { ed.value = b.solution; ed.area.dispatchEvent(new Event('input')); extra.hidden = true; ed.el.scrollIntoView({ block: 'nearest' }); } }, 'Put in editor');
    extra.replaceChildren(h('div', { class: 'wb-drawer-head' }, h('b', {}, 'One solution'), h('div', { class: 'row' }, use, h('button', { class: 'quiet', type: 'button', onclick: () => { extra.hidden = true; } }, 'Hide'))), h('pre', { class: 'code', tabindex: '0' }, h('code', { html: highlight(b.solution, 'python') })));
  } }, 'Solution');
  const help = h('span', { hidden: true }, answerBtn);
  let film = null;
  const closeFilm = (focusBack = true) => { film?.stop(); film = null; stage.replaceChildren(); stage.hidden = true; out.hidden = false; if (focusBack) watchBtn.focus({ preventScroll: true }); };
  const openFilm = () => {
    film?.stop();
    out.hidden = true; stage.hidden = false;
    film = watcher({ file: s.file, checks: b.checks, helpers: b.helpers, code: () => ed.value, onClose: () => closeFilm(true), ask: (code, onLine) => runProject(code, { project: s.project, over: { [s.file]: ed.value }, onLine: (k, t) => onLine(t) }) });
    stage.replaceChildren(film.el);
  };
  const watchBtn = h('button', { class: 'quiet', type: 'button', onclick: () => { if (film) closeFilm(true); else openFilm(); } }, icon('eye'), 'Watch');
  state.watch = () => { openFilm(); stage.scrollIntoView({ block: 'nearest' }); };
  const resetBtn = h('button', { class: 'quiet', type: 'button', onclick: () => { ed.value = b.starter; ed.area.dispatchEvent(new Event('input')); first(); showPendingSpecs(); } }, icon('reset'), 'Reset');

  const depPill = (f) => h('button', { type: 'button', class: 'fname', onclick: () => onInspectFile(f) }, f);
  const depInfo = (uses.length || by.length) && h('div', { class: 'wb-deps' },
    uses.length > 0 && h('span', {}, h('small', {}, 'Uses '), ...uses.map(depPill)),
    by.length > 0 && h('span', {}, h('small', {}, 'Used by '), ...by.map(depPill)));

  const mobTask = h('details', { class: 'wb-mob-task' },
    h('summary', {}, h('span', {}, `Task · ${s.file}`), h('small', {}, 'Tap to view')),
    h('div', { html: rich(asList(b.task)) }));

  tell(isBuilt(s) && store.get().built[s.slug]?.code === ed.value ? 'passed' : 'ready');
  const helpTimer = !isBuilt(s) ? setTimeout(() => { if (help.isConnected && mode !== 'passed') help.hidden = false; }, 120000) : null;
  first();
  showPendingSpecs();

  const el = h('section', { class: 'wb-right snippet' },
    mobTask,
    h('div', { class: 'wb-ide-head' },
      h('div', { class: 'wb-file-info' }, h('span', { class: 'file' }, s.file), depInfo),
      h('div', { class: 'row wb-ide-tools' }, copyBtn, hintBtn, watchBtn, help, resetBtn)),
    h('div', { class: 'wb-editor-wrap' }, ed.el),
    note,
    extra,
    h('div', { class: 'wb-runbar' }, runBtn, h('kbd', { class: 'wb-kbd' }, 'Ctrl+Enter'), status, h('span', { class: 'grow' }), nextBtn),
    consoleBox);
  return { el, focus: () => ed.focus() };
}

// ---------- your real repository ----------
async function repoBox(s, state) {
  if (!['localhost', '127.0.0.1'].includes(location.hostname)) return '';
  const wrap = h('section', { class: 'repo' }, h('h2', {}, 'Take it to your repo'));
  const mineBtn = h('button', { class: 'quiet', onclick: () => copy(state.code(), mineBtn) }, copyLabel(`Copy my ${s.file}`));
  const file = s.repo || s.file;
  let r = null;
  try { r = await (await fetch(`/api/repo/${file}`)).json(); } catch { /* offline */ }
  if (!r?.found) return '';
  const text = r?.text, [find, say] = (s.probe || '').split(' :: ');
  if (text != null && find) {
    const all = text.replace(/\r/g, '').split('\n'), at = all.findIndex((l) => new RegExp(find).test(l));
    if (at < 0) wrap.append(h('p', {}, h('b', { class: 'ok' }, 'Looks done. '), `The line this step is about is no longer in your ${file}.`));
    else wrap.append(h('p', { html: rich(say).replace(/^<p>|<\/p>\s*$/g, '') }), h('figure', { class: 'snippet' }, h('figcaption', {}, h('span', { class: 'file' }, `Your ${file}, line ${at + 1}`)), h('pre', { class: 'code peek', tabindex: '0', html: all.slice(Math.max(0, at - 3), at + 5).map((l, i) => `<span class="${i + Math.max(0, at - 3) === at ? 'hot' : ''}">${highlight(l, 'python') || ' '}</span>`).join('') })));
  } else if (text == null) wrap.append(h('p', {}, `Your repo has no ${file} yet. This step is a good first version of it.`));
  else if (text === '') wrap.append(h('p', {}, `Your ${file} exists and is empty. It was waiting for this.`));
  else wrap.append(h('p', {}, `This belongs in your ${file}.`));
  if (s.repodo) wrap.append(h('p', { html: rich(s.repodo).replace(/^<p>|<\/p>\s*$/g, '') }));
  const row = h('div', { class: 'row' }, mineBtn);
  if (s.try && text) {
    const res = h('div', { role: 'status' }), t = h('button', { class: 'quiet', onclick: async () => { t.disabled = true; const x = await runProject(text, { project: s.project, over: { [s.file]: text }, checks: state.checks, helpers: state.helpers }); t.disabled = false; res.replaceChildren(x.ok ? h('ul', { class: 'checks' }, x.results.map((c) => h('li', { class: c.ok ? 'pass' : 'fail' }, h('b', {}, c.ok ? 'Pass' : 'Not yet'), ' ', c.label))) : h('p', {}, x.text.split('\n').pop())); } }, `Run the checks on my real ${file}`);
    row.append(t); wrap.append(row, res);
  } else wrap.append(row);
  return wrap;
}

function deeper(s) {
  return refs(s.deep).map(({ slug, head }) => {
    const c = M.chapters.find((x) => x.slug === slug);
    if (!c) return null;
    const d = h('details', { class: 'wb-extra wb-deep' },
      h('summary', {},
        h('span', {}, `Theory: ${head || c.title}`),
        h('small', {}, head ? c.title : 'Full chapter')));
    d.addEventListener('toggle', async () => {
      if (!d.open || d.dataset.full) return;
      d.dataset.full = 1;
      const text = await body({ ...c, kind: 'c' });
      const part = head ? text.split(/^## /m).slice(1).find((t) => t.split('\n')[0].trim() === head) : null;
      d.append(
        h('div', { class: 'wb-deep-body' },
          part ? renderPage(part.slice(part.indexOf('\n')), `${slug}@${head}`).el : h('p', {}, h('a', { href: `#/c/${slug}` }, `Open “${c.title}”`)),
          part && h('p', { class: 'wb-deep-link' }, h('a', { href: `#/c/${slug}` }, `Read full chapter: ${c.title}`, icon('right', 'end')))));
    });
    return d;
  }).filter(Boolean);
}

// Quick recall bridge at the start of a new step when the previous step has an unmastered term.
function prevStepRecall(prev) {
  if (!prev) return null;
  const fresh = cardsOf(prev).filter((slug) => boxOf(slug) < 1);
  if (!fresh.length) return null;
  const t = terms.get(fresh[0]);
  if (!t) return null;
  const nextD = nextDaysFor(boxOf(t.slug));
  const bodyBox = h('div', { class: 'warmup-body', hidden: true });
  const wrap = h('section', { class: 'warmup' });
  const finish = (right) => {
    grade(`term:${t.slug}`, right);
    store.save((s) => { (s.met ??= {})[t.slug] ??= Date.now(); });
    wrap.replaceWith(h('p', { class: 'warmup-pill' }, h('span', { class: right ? 'ok' : 'muted' }, icon(right ? 'check' : 'repeat')), right ? ` Recalled ${t.name}. Next review in ${nextD}d.` : ` ${t.name} queued for tomorrow’s Review.`));
  };
  const flipBtn = h('button', { class: 'quiet', type: 'button', onclick: () => {
    bodyBox.hidden = false;
    flipBtn.style.visibility = 'hidden'; // keeps Skip from sliding under the pointer
    const yes = h('button', { class: 'primary', type: 'button', onclick: () => finish(true) }, `Got it · ${nextD}d`);
    bodyBox.replaceChildren(
      h('p', { class: 'fc-def', html: richInline(t.what) }),
      t.use && h('p', { class: 'fc-use', html: `<b>Why it matters:</b> ${richInline(t.use)}` }),
      h('div', { class: 'fc-rate' },
        h('button', { class: 'quiet fc-again', type: 'button', onclick: () => finish(false) }, 'Practice again'),
        yes));
    yes.focus({ preventScroll: true });
  } }, 'Flip to check');
  const skipBtn = h('button', { class: 'quiet warmup-skip', type: 'button', onclick: () => wrap.remove() }, 'Skip');
  wrap.replaceChildren(
    h('div', { class: 'warmup-top' },
      h('div', {},
        h('span', { class: 'fc-kind' }, `Quick recall · from ${prev.title}`),
        h('p', {}, 'Before diving in, can you explain ', h('b', {}, t.name), ' in your own words?')),
      h('div', { class: 'row' }, flipBtn, skipBtn)),
    bodyBox);
  return wrap;
}

// ---------- the step page (freeCodeCamp-inspired 2-pane split workbench) ----------
export async function stepPage(main, x, text) {
  const s = steps.find((y) => y.slug === x.slug);
  store.save((st) => { st.lastStep = s.slug; });
  const blocks = parseStep(text), b = blocks.find((x) => x.kind === 'build');
  const state = { project: s.project, file: s.file, plays: [], draft: store.get().drafts[s.slug], last: null, checks: b.checks, helpers: b.helpers, code: () => state.draft ?? store.get().built[s.slug]?.code ?? b.starter, passed: () => isBuilt(s) };
  const pr = projectOf(s), i = pr.steps.indexOf(s), prev = i > 0 ? pr.steps[i - 1] : null, next = pr.steps[i + 1], stage = stagesOf(pr).find((g) => g.name === (s.stage || '')), home = `#/b/${pr.slug}`;
  const totalFiles = pr.steps.length + Object.keys(P.projects[pr.slug].lib).length;
  const explorer = codebaseExplorer(pr, s.file, { compact: true });
  const stepCards = cardsOf(s), hasTeaser = Boolean(teaser(s)), hasCheckpoint = stepCards.length > 0 || hasTeaser;
  const stepPlays = blocks.filter((k) => k.kind === 'play').map((k) => play(k, state));
  const projDemo = pr.slug === 'contexttrace' ? systemView({ here: s.node }) : demoOf(pr, false);
  const hasDemo = stepPlays.length > 0 || Boolean(projDemo?.el);

  const progFill = h('i', { style: `width:${Math.round((doneIn(pr) / Math.max(1, pr.steps.length)) * 100)}%` });
  const progCount = h('span', { class: 'wb-prog-txt' }, `${doneIn(pr)}/${pr.steps.length} built`);
  const onPass = {
    next: () => { location.hash = next ? link(next) : `${home}/scratch`; },
    nextLabel: next ? 'Next step' : 'Rebuild from scratch',
    passed: () => {
      progFill.style.width = `${Math.round((doneIn(pr) / Math.max(1, pr.steps.length)) * 100)}%`;
      progCount.textContent = `${doneIn(pr)}/${pr.steps.length} built`;
      explorer.refresh();
      dock.refresh();
    },
  };

  let n = 0, drawn = false;
  // Text after the exercise is the recap, so it is shown below the task and not in front of it.
  const recap = blocks.slice(blocks.indexOf(b)).filter((k) => k.kind === 'md').map((k) => h('div', { class: 'talk recap', html: rich(k.text) }));
  const lessonFlow = blocks.flatMap((k) => {
    if (k.kind === 'md' && blocks.indexOf(k) > blocks.indexOf(b)) return null;
    if (k.kind === 'md') { const now = !drawn; drawn = true; return [h('div', { class: 'talk', html: rich(k.text) }), now && drawings(places.step[s.slug]), now && stepQuote(s)]; }
    if (k.kind === 'predict') return choices(k, `${s.slug}?${n++}`, h('p', { class: 'ask', html: richInline(k.q) }));
    if (k.kind === 'work') return choices(k, `${s.slug}?${n++}`, h('div', { class: 'chat' }, h('p', { class: 'who' }, k.who), h('p', { class: 'bubble', html: richInline(k.text.replace(/^"|"$/g, '')) })));
    if (k.kind === 'play') return null;
    const now = !drawn; drawn = true;
    return [now && drawings(places.step[s.slug]), now && stepQuote(s)];
  }).filter(Boolean);

  const mobCodeBadge = h('span', { class: 'wb-mob-badge' }, `${b.checks.length} tests`);
  let mobView = 'lesson';
  const mobBtns = {};
  const wbGrid = h('div', { class: 'wb-grid', 'data-mob': 'lesson' });
  const setMobView = (v, focusEditor = false) => {
    mobView = v;
    wbGrid.dataset.mob = v;
    for (const [k, btn] of Object.entries(mobBtns)) { btn.classList.toggle('on', k === v); btn.setAttribute('aria-pressed', String(k === v)); }
    if (v === 'code' && focusEditor) ide.focus();
  };

  const taskCard = h('section', { class: 'wb-task' },
    h('span', { class: 'fc-kind' }, `Your task · ${s.file}`),
    h('div', { html: rich(asList(b.task)) }),
    h('button', { type: 'button', class: 'primary wb-mob-go', onclick: () => { setMobView('code', true); scrollTo({ top: 0, behavior: glide() }); } }, icon('code'), 'Open code editor'));
  const prodExtra = s.prod && h('details', { class: 'wb-extra prod-extra', open: true }, h('summary', {}, icon('server'), 'In production'), h('div', { html: rich(s.prod) }));
  const deepItems = deeper(s);
  const furtherEl = further((l) => l.kind === 'project' && l.steps.includes(s.slug));
  const furtherExtra = furtherEl && h('details', { class: 'wb-extra' }, h('summary', {}, 'Go further'), furtherEl);
  const repoEl = pr.slug === 'contexttrace' ? await repoBox(s, state) : '';
  const checkBar = hasCheckpoint && h('div', { class: 'wb-checkbar' },
    h('span', { class: 'muted' }, [hasTeaser && 'Brain teaser', stepCards.length && `${stepCards.length} flashcard${stepCards.length === 1 ? '' : 's'}`].filter(Boolean).join(' · ')),
    h('button', { class: 'quiet', type: 'button', onclick: () => openStepCheckpoint(s, next, home) }, 'Practice check-in'));

  const lessonPane = h('div', { class: 'wb-pane prose step' },
    h('h1', { class: 'wb-title' }, s.title),
    prevStepRecall(prev),
    ...lessonFlow,
    taskCard,
    ...recap,
    prodExtra,
    checkBar,
    ...deepItems,
    furtherExtra,
    repoEl);

  const codebasePane = h('div', { class: 'wb-pane', hidden: true }, explorer.el);
  const demoPane = hasDemo ? h('div', { class: 'wb-pane', hidden: true }, ...stepPlays, projDemo?.el) : null;

  let demoStarted = false, activeTab = 'lesson', sheetOpen = false;
  const startDemo = () => {
    if (demoStarted || !hasDemo) return;
    demoStarted = true;
    state.plays.forEach((f) => f());
    projDemo?.ask?.();
  };
  const panes = { lesson: lessonPane, codebase: codebasePane, ...(demoPane ? { demo: demoPane } : {}) };
  const tabBtns = new Map();
  let wbLeft = null;
  const setTab = (key) => {
    activeTab = key;
    if (demoPane && wbLeft && demoPane.parentElement !== wbLeft) wbLeft.append(demoPane);
    for (const [k, p] of Object.entries(panes)) p.hidden = k !== key;
    for (const [k, btn] of tabBtns) { btn.classList.toggle('on', k === key); btn.setAttribute('aria-selected', String(k === key)); }
    if (key === 'demo') startDemo();
  };
  const tabDefs = [['lesson', 'Lesson'], ['codebase', `Codebase (${totalFiles})`], ...(hasDemo ? [['demo', 'Live demo']] : [])];
  const tabBar = h('div', { class: 'wb-tabs', role: 'tablist' }, tabDefs.map(([k, lbl]) => {
    const btn = h('button', { type: 'button', role: 'tab', class: `wb-tab${k === 'lesson' ? ' on' : ''}${k === 'demo' ? ' wb-tab-demo' : ''}`, 'aria-selected': String(k === 'lesson'), onclick: () => setTab(k) }, lbl);
    tabBtns.set(k, btn);
    return btn;
  }));

  const ide = workbenchIDE(b, s, state, {
    onPass,
    hasCheckpoint,
    onCheckpoint: () => openStepCheckpoint(s, next, home),
    onInspectFile: (file) => { setTab('codebase'); explorer.select(file); setMobView('lesson'); },
    onStatusBadge: (txt, tone) => { mobCodeBadge.textContent = txt; mobCodeBadge.dataset.tone = tone || 'idle'; },
  });

  let demoSheet = null, demoSheetBg = null, demoBtn = null;
  const closeDemoSheet = () => {
    if (!demoSheet || !sheetOpen) return;
    sheetOpen = false;
    demoSheet.style.transform = '';
    demoSheet.classList.remove('open');
    demoSheetBg.classList.remove('open');
    demoSheet.setAttribute('aria-hidden', 'true');
    demoSheet.inert = true;
    demoBtn?.classList.remove('sheet-on');
    demoBtn?.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('sheet-open');
    // Hand the demo back once the sheet has slid away, so it does not empty on the way out.
    setTimeout(() => {
      if (sheetOpen || !demoPane || !wbLeft || demoPane.parentElement === wbLeft) return;
      wbLeft.append(demoPane);
      demoPane.hidden = activeTab !== 'demo';
    }, 200);
  };
  const openDemoSheet = () => {
    if (!demoSheet || !demoPane) return;
    if (sheetOpen) { closeDemoSheet(); return; }
    sheetOpen = true;
    demoSheetBody.append(demoPane);
    demoPane.hidden = false;
    startDemo();
    demoSheet.inert = false;
    demoSheet.setAttribute('aria-hidden', 'false');
    demoSheet.classList.add('open');
    demoSheetBg.classList.add('open');
    demoBtn?.classList.add('sheet-on');
    demoBtn?.setAttribute('aria-expanded', 'true');
    document.body.classList.add('sheet-open');
  };
  let demoSheetBody = null;
  if (hasDemo) {
    demoSheetBg = h('div', { class: 'wb-sheet-bg', 'aria-hidden': 'true', onclick: closeDemoSheet });
    const sheetHead = h('div', { class: 'wb-sheet-head' },
      h('span', { class: 'wb-sheet-handle', 'aria-hidden': 'true' }),
      h('div', { class: 'wb-sheet-row' },
        h('div', { class: 'wb-sheet-title' }, h('b', {}, 'Live demo'), h('small', {}, pr.title)),
        h('button', { type: 'button', class: 'quiet', onclick: closeDemoSheet }, 'Close')));
    demoSheetBody = h('div', { class: 'wb-sheet-body' });
    demoSheet = h('section', { class: 'wb-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': `${pr.title} live demo`, 'aria-hidden': 'true' }, sheetHead, demoSheetBody);
    demoSheet.inert = true;

    let dragY = 0, dragging = false, lastY = 0, lastT = 0, speed = 0;
    sheetHead.addEventListener('touchstart', (e) => {
      if (e.target.closest('button')) return;
      dragY = lastY = e.touches[0].clientY; lastT = e.timeStamp; speed = 0;
      dragging = true;
      demoSheet.style.transition = 'none';
    }, { passive: true });
    sheetHead.addEventListener('touchmove', (e) => {
      if (!dragging) return;
      const y = e.touches[0].clientY, dy = Math.max(0, y - dragY);
      speed = (y - lastY) / Math.max(1, e.timeStamp - lastT); lastY = y; lastT = e.timeStamp;
      demoSheet.style.transform = `translateY(${dy}px)`;
    }, { passive: true });
    sheetHead.addEventListener('touchend', (e) => {
      if (!dragging) return;
      dragging = false;
      demoSheet.style.transition = '';
      const dy = Math.max(0, (e.changedTouches[0]?.clientY ?? dragY) - dragY);
      if (e.timeStamp - lastT > 50) speed = 0; // the finger stopped before lifting
      if ((dy > 72 && speed > -.11) || (dy > 10 && speed > .11)) closeDemoSheet(); // far enough, or a flick
      else demoSheet.style.transform = '';
    });
    sheetHead.addEventListener('touchcancel', () => { dragging = false; demoSheet.style.transition = ''; demoSheet.style.transform = ''; });

    const onKey = (e) => { if (e.key === 'Escape' && sheetOpen) closeDemoSheet(); };
    const deskMql = matchMedia('(min-width: 1024px)');
    const onResize = (e) => {
      if (e.matches && sheetOpen) closeDemoSheet();
      else if (!e.matches && activeTab === 'demo') setTab('lesson');
    };
    addEventListener('keydown', onKey);
    deskMql.addEventListener?.('change', onResize);
    addEventListener('hashchange', () => {
      closeDemoSheet();
      removeEventListener('keydown', onKey);
      deskMql.removeEventListener?.('change', onResize);
    }, { once: true });

    demoBtn = h('button', { type: 'button', class: 'wb-mob-btn wb-mob-demo', 'aria-expanded': 'false', onclick: openDemoSheet },
      h('span', { class: 'wb-demo-dot', 'aria-hidden': 'true' }), 'Demo');
  }

  mobBtns.lesson = h('button', { type: 'button', class: 'wb-mob-btn on', 'aria-pressed': 'true', onclick: () => { if (activeTab === 'demo') setTab('lesson'); setMobView('lesson'); } }, 'Lesson');
  mobBtns.code = h('button', { type: 'button', class: 'wb-mob-btn', 'aria-pressed': 'false', onclick: () => setMobView('code', true) }, 'Code ', mobCodeBadge);
  const mobBar = h('div', { class: `wb-mob-bar${hasDemo ? ' has-demo' : ''}`, role: 'group', 'aria-label': 'Switch between Lesson, Code, and Live demo' }, mobBtns.lesson, mobBtns.code, demoBtn);

  const wbBar = h('div', { class: 'wb-bar' },
    h('div', { class: 'wb-bar-l' },
      h('a', { class: 'wb-proj', href: home }, icon('left'), pr.title),
      h('span', { class: 'wb-sep', 'aria-hidden': 'true' }, '/'),
      h('span', { class: 'muted' }, `${stage.name ? `${stage.name} · ` : ''}Step ${i + 1} of ${pr.steps.length}`),
      h('div', { class: 'wb-prog', 'aria-hidden': 'true' }, progFill),
      progCount),
    h('div', { class: 'wb-bar-r' },
      h('button', { class: 'quiet', type: 'button', onclick: () => document.querySelector('#menu')?.click() }, icon('list'), 'Steps'),
      prev && h('a', { class: 'quiet', href: link(prev), title: prev.title }, icon('left'), 'Prev'),
      next ? h('a', { class: 'quiet', href: link(next), title: next.title }, 'Next', icon('right', 'end')) : h('a', { class: 'quiet', href: `${home}/scratch` }, 'Rebuild', icon('right', 'end'))));

  wbLeft = h('section', { class: 'wb-left' }, tabBar, lessonPane, codebasePane, demoPane);
  wbGrid.replaceChildren(wbLeft, ide.el);

  main.replaceChildren(h('div', { class: 'workbench' },
    wbBar,
    mobBar,
    wbGrid,
    demoSheetBg,
    demoSheet));
  dock.project(s);
  return { get code() { return state.code(); }, get last() { return state.last; }, checks: b.checks, watch: () => state.watch() };
}

// ---------- the system, alive ----------
const NODES = [['When a document arrives', [['upload', 'Upload'], ['store', 'Store'], ['worker', 'Worker'], ['chunk', 'Chunk'], ['embed', 'Embed']]],
  ['When someone asks', [['guard', 'Permissions'], ['search', 'Search'], ['rerank', 'Rerank'], ['decide', 'Answer or abstain'], ['prompt', 'Prompt'], ['model', 'Model'], ['check', 'Check citations']]],
  ['Around it all', [['evaluate', 'Evaluate'], ['trace', 'Trace'], ['protect', 'Protect'], ['agent', 'Act'], ['release', 'Release']]]];
function systemView({ here, big } = {}) {
  const mineSteps = steps.filter((s) => s.project === 'contexttrace');
  let hereNode = here, turn = 0;
  const cell = {}, count = (id) => { const ss = mineSteps.filter((s) => s.node === id), d = ss.filter(isBuilt).length; return { ss, d, state: !d ? 'none' : d === ss.length ? 'full' : 'part' }; };
  const map = h('div', { class: 'map' }, NODES.map(([lane, ns]) => h('div', { class: 'lane-n' }, h('p', {}, lane), h('ol', {}, ns.map(([id, label]) => { const { ss, d, state } = count(id); const go = ss.find((s) => !isBuilt(s)) || ss[0]; return h('li', {}, cell[id] = h('a', { href: go ? link(go) : '#/', class: `node ${state}${id === hereNode ? ' here' : ''}`, 'aria-label': `${label}, ${d} of ${ss.length} built` }, label, h('small', {}))); })))));
  const out = h('div', { class: 'reply-box', 'aria-live': 'polite' });
  const q = h('input', { type: 'text', id: big ? 'askbig' : 'askit', value: 'How early must I ask for vacation?' });
  const mineCount = h('b', {}, `${mineSteps.filter(isBuilt).length} of ${mineSteps.length}`);
  const refresh = () => {
    mineCount.textContent = `${mineSteps.filter(isBuilt).length} of ${mineSteps.length}`;
    for (const [, ns] of NODES) for (const [id, label] of ns) {
      const { ss, d, state } = count(id), go = ss.find((s) => !isBuilt(s)) || ss[0], el = cell[id];
      el.href = go ? link(go) : '#/';
      el.className = `node ${state}${id === hereNode ? ' here' : ''}`;
      el.setAttribute('aria-label', `${label}, ${d} of ${ss.length} built`);
    }
  };
  const ask = async (e) => {
    e?.preventDefault();
    const myTurn = ++turn;
    send.disabled = true;
    tries.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    if (!out.children.length) out.replaceChildren(h('p', { class: 'muted' }, 'Starting Python. The first time takes a few seconds.'));
    let got = null;
    const r = await runProject(`import json, system\nprint("__FB_JSON__" + json.dumps(system.ask(json.loads(${JSON.stringify(JSON.stringify(q.value))}))))`, { project: 'contexttrace', onLine: (k, t) => { if (t.startsWith('__FB_JSON__')) { try { got = JSON.parse(t.slice(11)); } catch { /* ignore non-JSON */ } } } });
    if (myTurn !== turn) return;
    send.disabled = false;
    tries.querySelectorAll('button').forEach((b) => { b.disabled = false; });
    if (!got) { out.replaceChildren(h('p', { class: 'say' }, r?.text?.split('\n').pop() || 'Nothing came back.')); return; }
    const a = got;
    Object.values(cell).forEach((c) => { c.classList.remove('lit', 'broke'); c.lastChild.textContent = ''; });
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (const t of a.trace) { if (myTurn !== turn) return; if (!cell[t.node]) continue; cell[t.node].classList.add(t.bad ? 'broke' : 'lit'); cell[t.node].lastChild.textContent = `${t.ms} ms`; if (!still) await new Promise((x) => setTimeout(x, 90)); }
    if (myTurn !== turn) return;
    out.replaceChildren(h('p', { class: `ans ${a.state}` }, a.answer), a.sources.length > 0 && h('details', {}, h('summary', {}, a.state === 'answered' ? 'Sources and trace' : 'What it found, and why it stopped'), h('ol', { class: 'pieces' }, a.sources.map((s) => h('li', {}, h('span', {}, s.content), h('small', {}, `${s.id} · ${s.score}`)))), h('ul', { class: 'tr' }, a.trace.map((t) => h('li', {}, h('b', {}, t.node), ' ', t.note)))) || '');
  };
  const send = h('button', { class: big ? 'primary' : 'quiet' }, 'Ask');
  const tries = h('div', { class: 'tries' }, ['What does error E-4012 mean?', 'What is the salary of the CEO?', 'How many days of parental leave do fathers get?'].map((t) => h('button', { type: 'button', class: 'quiet', onclick: () => { q.value = t; ask(); } }, t)));
  return { el: h('div', { class: `system${big ? ' big' : ''}` }, h('p', { class: 'mine' }, mineCount, ' files are yours'), map, h('form', { onsubmit: ask }, h('label', { for: q.id }, 'Ask your ContextTrace'), h('div', { class: 'row' }, q, send)), big && tries, out), ask, refresh, setHere(n) { hereNode = n; refresh(); } };
}

// ---------- a step as plain text, for downloads ----------
export const plainStep = (text) => plainTerms(parseStep(text).map((b) => {
  if (b.kind === 'md') return b.text;
  if (b.kind === 'play') return `**${b.title}** (interactive in Almanac)\n`;
  if (b.kind === 'predict' || b.kind === 'work') return `**${b.kind === 'work' ? `${b.who}:` : 'Think first.'}** ${b.q || b.text}\n\n${b.options.map((o) => `- ${o.right ? '**Best.** ' : ''}${o.text} ${o.reply}`).join('\n')}\n`;
  return `## Build it\n\n${b.task}\n\n\`\`\`python Start\n${b.starter}\n\`\`\`\n\n${b.notes.map((n) => `- \`${n.find}\`: ${n.text}`).join('\n')}\n\n\`\`\`python One solution\n${b.solution}\n\`\`\`\n`;
}).join('\n'));
export const plainGlossary = () => plainTerms(P.terms.map((t) => `## ${t.name}\n\n${t.what}${t.explain ? `\n\n${t.explain}` : ''}${t.example ? `\n\nExample: ${t.example}` : ''}${t.use ? `\n\nWhy it matters: ${t.use}` : ''}${t.heard ? `\n\nAt work: “${t.heard}” ${t.means}` : ''}\n`).join('\n'));

// A task that describes several functions reads better as one line for each.
const asList = (t) => { const p = t.trim().split(/(?<=[.:;]\)?) (?=`)/); return p.length > 2 && !/\n/.test(t.trim()) ? p.map((x) => `- ${x}`).join('\n') : t; };
// ---------- the project as one codebase ----------
const imports = (code) => [...code.matchAll(/^\s*(?:from (\w+) import|import ([\w, ]+))/gm)].flatMap((m) => (m[1] ? [m[1]] : m[2].split(/,\s*/).map((s) => s.trim().split(/\s+/)[0]).filter(Boolean)));
// Which files each file needs, and which files need it, read from the import lines.
const graphs = new Map();
function graph(b) {
  if (graphs.has(b.slug)) return graphs.get(b.slug);
  const p = P.projects[b.slug], all = { ...p.lib, ...p.solutions }, names = Object.keys(all), uses = {}, usedBy = Object.fromEntries(names.map((n) => [n, []]));
  for (const n of names) { uses[n] = [...new Set(imports(all[n]))].map((m) => `${m}.py`).filter((f) => f !== n && f in all); for (const u of uses[n]) usedBy[u].push(n); }
  const g = { uses, usedBy }; graphs.set(b.slug, g); return g;
}
const stepFor = (b, file) => b.steps.find((s) => s.file === file);
function fileCard(b, file) {
  const s = stepFor(b, file), g = graph(b), yours = s && isBuilt(s), text = files(b.slug)[file];
  const list = (label, fs) => fs.length > 0 && h('p', { class: 'wires' }, label, ' ', fs.map((f) => fileButton(b, f)));
  const show = h('pre', { class: 'code', tabindex: '0' }, h('code', { html: highlight(text, 'python') }));
  const closed = s && !yours;
  return h('div', { class: 'filecard' }, h('h2', {}, file), h('p', { class: 'muted' }, !s ? 'Support file provided for you (simulates external data or APIs).' : yours ? 'Built by you and passing all checks.' : 'Not built yet. Using the reference version until you complete this step.'),
    s && h('p', {}, `${s.gives}. `, h('a', { href: link(s) }, yours ? 'Revisit this lesson' : 'Open this lesson')), list('Uses', g.uses[file]), list('Used by', g.usedBy[file]),
    closed ? h('details', {}, h('summary', {}, 'Peek at the reference file'), show) : show);
}
const fileButton = (b, f, here) => { const s = stepFor(b, f); return h('button', { class: `fname${!s ? ' given' : isBuilt(s) ? ' wrote' : ''}${f === here ? ' here' : ''}`, onclick: () => dock.show(fileCard(b, f), f), 'aria-current': f === here ? 'true' : null }, f); };
function codebase(b, here) {
  const given = Object.keys(P.projects[b.slug].lib), notes = milestones(b);
  return h('div', { class: 'tree' }, stagesOf(b).map((g) => h('section', { class: g.steps.some((s) => s.file === here) ? 'now' : '' }, g.name && h('h3', {}, g.name), g.name && notes[g.name] && g.steps.some((s) => s.file === here) && h('p', {}, `${notes[g.name]}.`), h('div', {}, [...new Set(g.steps.map((s) => s.file))].map((f) => fileButton(b, f, here))))),
    given.length > 0 && h('section', {}, h('h3', {}, 'Provided support files'), h('div', {}, given.map((f) => fileButton(b, f, here)))));
}
const milestones = (b) => Object.fromEntries((b.milestones || '').split(' | ').filter(Boolean).map((x) => x.split(' :: ')));
// Where this file sits: what it is built on, and what will be built on it.
function fits(s) {
  const b = projectOf(s), g = graph(b), uses = g.uses[s.file] || [], by = g.usedBy[s.file] || [];
  if (!uses.length && !by.length) return '';
  const col = (label, fs, none) => h('div', {}, h('small', {}, label), h('div', {}, fs.length ? fs.map((f) => fileButton(b, f)) : h('span', { class: 'muted' }, none)));
  return h('section', { class: 'fits', 'aria-label': 'Where this file fits' }, col('Built on', uses, 'no other file'), h('div', { class: 'self' }, h('small', {}, 'You write'), h('b', {}, s.file)), col('Used later by', by, 'the outside'));
}
const CHECK = `"""Checks every file of this project:  python check.py   or   python check.py ledger.py"""
import json, sys
want, bad = sys.argv[1:], 0
for part in json.load(open("checks.json", encoding="utf-8")):
    if want and part["file"] not in want: continue
    space, results = {"__name__": "check"}, []
    try:
        exec(compile(open(part["file"], encoding="utf-8").read(), part["file"], "exec"), space)
        exec(part["helpers"], space)
    except Exception as e:
        print(f"-- {part['file']}: {type(e).__name__}: {e}"); bad += 1; continue
    for label, expr in part["checks"]:
        try: ok, why = bool(eval(expr, space)), ""
        except Exception as e: ok, why = False, f"  ({type(e).__name__}: {e})"
        results.append(ok)
        if not ok: print(f"   not yet: {part['file']}: {label}{why}"); bad += 1
    if all(results): print(f"ok {part['file']}")
sys.exit(1 if bad else 0)
`;
const wrapText = (t, n = 96) => t.replace(/\s+/g, ' ').trim().split(' ').reduce((ls, w) => { if ((ls.at(-1) + w).length > n) ls.push(''); ls[ls.length - 1] += `${w} `; return ls; }, ['']).map((l) => `# ${l.trim()}`).join('\n');
// A folder that runs outside the browser. empty: only the names and the tasks, to write by hand in your own editor.
export function projectFiles(b, empty = false) {
  const p = P.projects[b.slug], all = files(b.slug), out = {};
  for (const f of Object.keys(p.lib)) out[f] = all[f];
  for (const s of b.steps) out[s.file] = empty ? `# ${s.title}\n#\n${wrapText(plainTerms(p.parts[s.slug].task))}\n#\n# It must contain:\n${signatures(p.solutions[s.file]).map((l) => `#   ${l}`).join('\n')}\n` : all[s.file];
  if (Object.values(all).some((t) => imports(t).includes('view'))) out['view.py'] = P.lib['view.py'];
  out['checks.json'] = JSON.stringify(b.steps.map((s) => ({ file: s.file, helpers: p.parts[s.slug].helpers, checks: p.parts[s.slug].checks.map((c) => [c.label, c.expr]) })), null, 1);
  out['check.py'] = CHECK;
  const g = graph(b);
  out['README.md'] = `# ${b.title}\n\n${b.summary}\n\nNeeds Python 3.11 or newer${Object.values(all).some((t) => imports(t).includes('numpy')) ? ' and numpy' : ', nothing else'}.\n\n${b.run ? `    ${b.run}\n` : ''}    python check.py\n\n## The files\n${stagesOf(b).map((st) => `\n${st.name ? `### ${st.name}\n\n` : ''}${st.steps.map((s) => `- \`${s.file}\`: ${s.gives}.${g.uses[s.file].length ? ` Uses ${g.uses[s.file].join(', ')}.` : ''}`).join('\n')}\n`).join('')}`;
  return Object.fromEntries(Object.entries(out).map(([n, t]) => [`${b.slug}/${n}`, t]));
}
function wholeCode(b) {
  const get = (empty) => download(`${b.slug}${empty ? '-empty' : ''}.zip`, zip(projectFiles(b, empty)), 'application/zip');
  const totalFiles = b.steps.length + Object.keys(P.projects[b.slug].lib).length;
  return h('section', { class: 'whole' }, h('h2', {}, 'Run it on your computer'),
    h('p', { class: 'muted' }, `Download a standalone folder that runs with plain Python. ${b.run ? `“${b.run}” starts it, and “python check.py” tests` : '“python check.py” tests'} every file.`),
    h('div', { class: 'row' }, h('button', { class: 'quiet', onclick: () => get(false) }, 'Download finished code'), h('button', { class: 'quiet', onclick: () => get(true) }, 'Download empty starter')),
    h('details', {}, h('summary', {}, `Inspect all ${totalFiles} files`), codebase(b)));
}

// ---------- a project beside the step, running on your files ----------
function demoOf(b, big) {
  const state = { project: b.slug, plays: [], passed: () => true }, demo = P.projects[b.slug].demo;
  return { el: demo && play({ ...demo, title: demo.title || b.title, key: big ? 'page' : 'dock' }, state), ask: () => state.plays.forEach((f) => f()) };
}
export function projectView(s) {
  const b = projectOf(s);
  let hereFile = s.file;
  if (b.slug === 'contexttrace') {
    const v = systemView({ here: s.node }), treeHost = h('div', {}, codebase(b, hereFile));
    v.el.append(h('details', { class: 'allfiles' }, h('summary', {}, 'All the files'), treeHost));
    const draw = () => treeHost.replaceChildren(codebase(b, hereFile));
    return { ...v, refresh() { v.refresh(); draw(); }, update(step) { hereFile = step.file; v.setHere(step.node); draw(); } };
  }
  const count = h('b', {}, `${doneIn(b)} of ${b.steps.length}`), treeHost = h('div', {}, codebase(b, hereFile));
  const refresh = () => { count.textContent = `${doneIn(b)} of ${b.steps.length}`; treeHost.replaceChildren(codebase(b, hereFile)); };
  return { el: h('div', { class: 'system' }, h('p', { class: 'mine' }, count, ' files are yours'), treeHost), ask() {}, refresh, update(step) { hereFile = step.file; refresh(); } };
}

// ---------- the project page: clean hero + 3-tab workspace ----------
const partOf = (s) => P.projects[s.project].parts[s.slug];
function breakdown(b) {
  const seen = new Set(), gs = stagesOf(b), notes = milestones(b);
  const renderStep = (s) => {
    const fresh = partOf(s).terms.filter((t) => terms.has(t) && !seen.has(t)); fresh.forEach((t) => seen.add(t));
    return h('li', { class: isBuilt(s) ? 'done' : '' },
      h('div', {}, h('a', { href: link(s) }, s.title), isBuilt(s) && h('span', { class: 'sr' }, ' (built)'), h('p', {}, s.gives)),
      h('div', { class: 't' }, fresh.map((t) => h('button', { class: 'term', 'data-term': t }, terms.get(t).name))));
  };
  if (gs.length > 2) {
    const firstOpen = Math.max(0, gs.findIndex((g) => g.steps.some((s) => !isBuilt(s))));
    return h('div', { class: 'stage-cards' }, gs.map((g, idx) => {
      const built = g.steps.filter(isBuilt).length;
      return h('details', { class: `stage-card${built === g.steps.length ? ' done' : ''}`, open: idx === firstOpen },
        h('summary', {},
          h('div', {},
            h('span', { class: 'st-num' }, `Stage ${idx + 1}`),
            h('b', {}, g.name),
            notes[g.name] && h('p', { class: 'muted' }, notes[g.name])),
          h('span', { class: 'st-stat' }, `${built}/${g.steps.length} built`)),
        h('ol', { class: 'break' }, g.steps.map(renderStep)));
    }));
  }
  return h('ol', { class: 'break' }, gs.flatMap((g) => [g.name && h('li', { class: 'stage-h' }, h('h3', {}, g.name), notes[g.name] && h('p', {}, `${notes[g.name]}.`)), ...g.steps.map(renderStep)]));
}
export function projectPage(main, x, text) {
  const b = builds.find((y) => y.slug === x.slug), open = openIn(b), n = doneIn(b), after = builds[builds.indexOf(b) + 1];
  const d = b.slug === 'contexttrace' ? systemView({ big: true }) : demoOf(b, true);
  const briefs = (b.brief || '').split(',').map((s) => M.projects.find((p) => p.slug === s.trim())).filter(Boolean);
  const won = store.get().scratch[b.slug]?.done;
  const totalFiles = b.steps.length + Object.keys(P.projects[b.slug].lib).length;
  const cta = open ? h('a', { class: 'primary go', href: link(open) }, n ? `Continue: ${open.title}` : `Start: ${open.title}`, icon('right', 'end')) : h('a', { class: 'primary go', href: `#/b/${b.slug}/scratch` }, won ? 'Rebuild again from scratch' : 'Rebuild from scratch');
  const mdText = parseStep(text).filter((k) => k.kind === 'md').map((k) => k.text).join('\n\n');
  const sections = mdText.trim() ? mdText.trim().split(/(?=^## )/m) : [];
  const howTo = sections.filter((s) => /^## How to work here\b/.test(s));
  const contextProse = sections.filter((s) => !/^## How to work here\b/.test(s));
  const talk = (list) => list.length > 0 && h('div', { class: 'talk' }, list.map((s) => h('div', { html: rich(s) })));
  const projTerms = termsOf(b.slug);
  const familiarTerms = projTerms.filter((slug) => boxOf(slug) >= 1).length;
  const deckHost = h('div', { class: 'hub-deck', hidden: true });
  let deckMounted = false;
  const toggleProjDeck = () => {
    const isOpen = deckHost.hidden;
    if (isOpen && !deckMounted) { deckMounted = true; deckHost.replaceChildren(deck(projTerms, { title: `${b.title} flashcards` })); }
    deckHost.hidden = !isOpen;
    fcBtn.textContent = isOpen ? 'Hide flashcards' : 'Open flashcards';
    fcBtn.setAttribute('aria-expanded', String(isOpen));
  };
  const fcBtn = h('button', { class: 'quiet', type: 'button', 'aria-expanded': 'false', onclick: toggleProjDeck }, 'Open flashcards');
  const practiceHub = h('section', { class: 'practice-hub' },
    h('h2', {}, 'Practice'),
    h('div', { class: 'hub-grid' },
      projTerms.length > 0 && h('div', { class: 'hub-card' },
        h('div', { class: 'hub-meta' }, h('b', {}, icon('cards'), 'Flashcards'), h('span', { class: 'muted' }, `${familiarTerms} of ${projTerms.length} familiar`)),
        h('p', {}, 'Drill the terms and real-world jargon from this project on a spaced schedule.'),
        h('div', { class: 'prog', 'aria-hidden': 'true' }, h('i', { style: `width:${Math.round((familiarTerms / Math.max(1, projTerms.length)) * 100)}%` })),
        fcBtn),
      h('div', { class: 'hub-card' },
        h('div', { class: 'hub-meta' }, h('b', {}, icon('target'), 'Quick quiz'), h('span', { class: 'muted' }, 'Scenario mix')),
        h('p', {}, 'A fast mix of real-world decision questions pulled from across every lesson in this project.'),
        h('a', { class: 'quiet', href: `#/b/${b.slug}/quiz` }, 'Take the quiz', icon('right', 'end'))),
      h('div', { class: 'hub-card' },
        h('div', { class: 'hub-meta' }, h('b', {}, icon('reset'), 'Rebuild from scratch'), won && h('span', { class: 'ok' }, 'Completed')),
        h('p', {}, won ? 'You have already passed this once. Try it again in a week to see what stuck.' : 'Just the function signatures and the full test suite. Write the whole project by hand.'),
        h('a', { class: 'quiet', href: `#/b/${b.slug}/scratch` }, won ? 'Rebuild again' : 'Start with an empty file', icon('right', 'end')))),
    deckHost,
    briefs.length > 0 && h('div', { class: 'hub-briefs' }, h('h3', {}, 'Related real-world briefs'), h('ul', {}, briefs.map((p) => h('li', {}, h('a', { href: `#/p/${p.slug}` }, p.title), `: ${p.summary}`)))));

  const explorer = codebaseExplorer(b);
  const currPane = h('div', { class: 'proj-pane' }, talk(howTo), breakdown(b));
  const codePane = h('div', { class: 'proj-pane', hidden: true },
    h('section', { class: 'proj-cb' }, explorer.el));
const PROJECT_LABS = {
  contexttrace: 'retrieval',
  'vector-database': 'retrieval',
  attention: 'self-attention',
  'language-model': 'sampling',
  'document-pipeline': 'chunking',
  tokenizer: 'tokenizer',
};
const projectLab = (slug) => {
  const key = PROJECT_LABS[slug], l = key && labs[key];
  return l ? h('section', { class: 'lab', 'aria-label': `Lab: ${l.title}` }, h('h3', {}, l.title), h('p', {}, l.intro), l.mount()) : null;
};

const overPane = h('div', { class: 'proj-pane', hidden: true },
    ...[projectLab(b.slug), drawings(places.project[b.slug]), d.el].filter(Boolean));
  const prodPane = h('div', { class: 'proj-pane', hidden: true },
    talk(contextProse),
    practiceHub,
    wholeCode(b),
    projectReading(b),
    further((l) => l.kind === 'project' && l.slug === b.slug, 'Read and practise elsewhere'));

  let demoStarted = false;
  const panes = { curr: currPane, code: codePane, over: overPane, prod: prodPane };
  const tabBtns = new Map();
  const setTab = (key) => {
    for (const [k, p] of Object.entries(panes)) p.hidden = k !== key;
    for (const [k, btn] of tabBtns) { btn.classList.toggle('on', k === key); btn.setAttribute('aria-selected', String(k === key)); }
    if (key === 'over' && !demoStarted) { demoStarted = true; d.ask(); }
  };
  const gs = stagesOf(b);
  const tabBar = h('div', { class: 'proj-tabs', role: 'tablist' }, [
    ['curr', `Curriculum (${gs.length > 2 ? `${gs.length} stages · ` : ''}${b.steps.length} parts)`],
    ['code', `Codebase (${totalFiles} files)`],
    ['over', 'Architecture and demo'],
    ['prod', 'Production and practice'],
  ].map(([k, lbl]) => {
    const btn = h('button', { type: 'button', role: 'tab', class: `wb-tab${k === 'curr' ? ' on' : ''}`, 'aria-selected': String(k === 'curr'), onclick: () => setTab(k) }, icon({ curr: 'list', code: 'code', over: 'diagram', prod: 'server' }[k]), lbl);
    tabBtns.set(k, btn);
    return btn;
  }));

  main.replaceChildren(h('article', { class: 'page project' },
    h('header', { class: 'proj-hero' },
      h('p', { class: 'where' }, `${b.level} project · ${n ? `${n} of ` : ''}${b.steps.length} parts${n ? ' built' : ''}${gs.length > 2 ? ` · ${gs.length} stages` : ''}`),
      h('h1', {}, b.title),
      h('p', { class: 'lede' }, b.summary),
      h('div', { class: 'row proj-hero-cta' },
        cta,
        h('button', { class: 'quiet', type: 'button', onclick: () => { setTab('code'); tabBar.scrollIntoView({ behavior: glide(), block: 'start' }); } }, icon('code'), 'Explore codebase'),
        h('button', { class: 'quiet', type: 'button', onclick: () => download(`${b.slug}.zip`, zip(projectFiles(b, false)), 'application/zip') }, icon('download'), 'Download .zip')),
      n > 0 && h('div', { class: 'prog', 'aria-hidden': 'true' }, h('i', { style: `width:${(n / b.steps.length) * 100}%` }))),
    tabBar,
    currPane, codePane, overPane, prodPane,
    h('nav', { class: 'turn', 'aria-label': 'Previous and next' }, h('a', { href: '#/projects' }, h('small', {}, 'Back to'), 'All projects'), after && h('a', { href: `#/b/${after.slug}` }, h('small', {}, 'Next project'), after.title))));
}

// ---------- the whole project from an empty file ----------
const ALL = (names) => Object.fromEntries(names.map((f) => [f, 'from whole import *\nfrom whole import __dict__ as _d\nglobals().update({k: v for k, v in _d.items() if not k.startswith("__")})\n']));
export async function scratchPage(main, x) {
  const b = builds.find((y) => y.slug === x.slug), groups = stagesOf(b), key = (g) => `${b.slug}${g.name ? `/${g.name}` : ''}`;
  let g = groups.find((y) => !store.get().scratch[key(y)]?.done) || groups[0];
  const live = { last: null, get code() { return ed.value; } };
  let ed;
  const host = h('div'), given = Object.entries(P.projects[b.slug].lib).filter(([n]) => n !== 'system.py');
  const draw = () => {
    const saved = () => store.get().scratch[key(g)] || {};
    ed = editor(saved().code || '', 'python', 'Your file');
    ed.area.addEventListener('input', () => store.save((s) => { s.scratch[key(g)] = { ...saved(), code: ed.value }; }));
    const out = h('div', { class: 'out', role: 'status', hidden: true });
    const rows = new Map(g.steps.map((s) => [s, h('li', {}, h('details', {}, h('summary', {}, signatures(P.projects[b.slug].solutions[s.file]).map((c) => h('code', {}, c))), h('div', { class: 'pad' }, h('div', { html: rich(partOf(s).task) }), h('a', { href: link(s) }, `See how you built it in “${s.title}”`))))]));
    const btn = h('button', { class: 'primary', 'data-run': true, onclick: async () => {
      if (btn.dataset.busy) { stop(); return; }
      btn.dataset.busy = 1; btn.textContent = 'Stop'; out.hidden = false; out.replaceChildren(h('p', { class: 'muted' }, 'Checking every part…'));
      const code = ed.value, list = [], results = []; let broken = '', good = 0;
      for (const s of g.steps) {
        const p = partOf(s), over = { ...ALL(g.steps.map((y) => y.file)), 'whole.py': code };
        const r = await runProject('import whole as _w\nglobals().update({k: v for k, v in vars(_w).items() if not k.startswith("__")})', { project: b.slug, over, checks: p.checks, helpers: p.helpers });
        if (!r.ok) { broken = r.text; break; }
        const fails = r.results.filter((c) => !c.ok); if (!fails.length) good++;
        results.push({ label: s.title, ok: !fails.length, why: fails[0] ? `${fails[0].label}${fails[0].why ? `: ${fails[0].why}` : ''}` : undefined });
        rows.get(s).className = fails.length ? '' : 'done';
        list.push(h('li', { class: fails.length ? 'fail' : 'pass' }, h('b', {}, fails.length ? 'Not yet' : 'Pass'), ' ', s.title, fails.length > 0 && h('span', { class: 'tip' }, fails[0].label, fails[0].why && [': ', h('code', {}, fails[0].why)])));
      }
      delete btn.dataset.busy; btn.textContent = 'Check my file';
      live.last = broken ? { ok: false, text: broken } : { ok: true, results, text: `${good} of ${g.steps.length} parts pass` };
      if (broken) { out.replaceChildren(h('div', { class: 'err' }, broken)); return; }
      out.replaceChildren(h('ul', { class: 'checks' }, list));
      if (good === g.steps.length) { store.save((s) => { s.scratch[key(g)] = { code, done: Date.now() }; bumpActivity(s, 'lessons'); if (groups.every((y) => s.scratch[key(y)]?.done)) s.scratch[b.slug] = { ...s.scratch[b.slug], done: Date.now() }; }); out.append(h('p', { class: 'gain' }, h('b', {}, 'You rebuilt this one from memory. '), 'Every check passes, written from scratch by you.')); }
    } }, 'Check my file');
    host.replaceChildren(groups.length > 1 ? h('fieldset', { class: 'ctl seg' }, h('legend', {}, 'Choose a stage'), h('div', {}, groups.map((y) => h('label', {}, h('input', { type: 'radio', name: 'stage', checked: y === g, onchange: () => { g = y; draw(); } }), h('span', {}, y.name))))) : '',
      h('h2', {}, 'Functions & classes to implement'), h('ul', { class: 'parts-need' }, [...rows.values()]),
      given.length ? h('h2', {}, 'Provided helper modules') : '', h('ul', { class: 'parts-need' }, given.map(([n, c]) => h('li', {}, h('details', {}, h('summary', {}, h('code', {}, `import ${n.slice(0, -3)}`)), h('pre', { class: 'code', tabindex: '0' }, h('code', { html: highlight(c, 'python') })))))),
      h('section', { class: 'snippet buildit' }, h('figcaption', {}, h('span', { class: 'file' }, 'everything.py')), ed.el, h('div', { class: 'row pad' }, btn), out));
  };
  draw();
  main.replaceChildren(h('article', { class: 'page project scratch' }, h('header', {}, h('p', { class: 'where' }, h('a', { href: `#/b/${b.slug}` }, b.title)), h('h1', {}, 'Rebuild from an empty file'), h('p', { class: 'lede' }, 'Put everything together in a single file without starter code. Expand any signature below if you need a quick reminder of what it should do. Coming back a week later to do this again is the best way to see what truly stuck.')), host));
  return live;
}

// ---------- home and side list ----------
const stepRow = (s, cur) => h('li', { class: isBuilt(s) ? 'done' : '' }, h('a', { href: link(s), 'aria-current': s.slug === cur ? 'page' : null }, h('span', {}, s.title), isBuilt(s) && h('span', { class: 'sr' }, ' (built)')));
export function buildNav(nav, cur) {
  const at = steps.find((s) => s.slug === cur), top = nav.scrollTop;
  if (!at) { nav.replaceChildren(); return; }
  const b = projectOf(at), gs = stagesOf(b), done = doneIn(b);
  nav.replaceChildren(h('a', { class: 'proj', href: `#/b/${b.slug}` }, b.title), h('div', { class: 'prog', 'aria-label': `${done} of ${b.steps.length} parts built` }, h('i', { style: `width:${(done / b.steps.length) * 100}%` })), h('div', { class: 'spine' }, gs.length > 1 ? gs.map((g) => h('details', { open: g.name === at.stage }, h('summary', {}, g.name, h('small', {}, `${g.steps.filter(isBuilt).length}/${g.steps.length}`)), h('ul', {}, g.steps.map((s) => stepRow(s, cur))))) : h('ul', {}, b.steps.map((s) => stepRow(s, cur)))));
  nav.scrollTop = top;
}
const LEVELS = [
  ['Start here', 'Brand new to coding? Start with this project. It is only Python, with no AI terms yet. Already comfortable with Python? Jump straight to Small.'],
  ['Small', 'The core building blocks inside almost every AI product: tokenizers, language models, neural nets, chat clients, extractors, and prompt labs.'],
  ['Medium', 'Complete, practical tools you can use at work: vector search, evaluation harnesses, coding agents, MCP servers, SQL analysts, and multimodal pipelines.'],
  ['Large', 'Production-shaped systems with real users, budgets, guardrails, voice latency, and browser automation. ContextTrace (40 parts) and LLM gateway (23 parts) are full multi-stage capstones; the others focus tightly on one subsystem.'],
  ['Expert', 'Focused systems-engineering modules (7–8 dense parts each): fine-tuning, GPU serving, silent-drift monitoring, and multi-tenant isolation. They cover infrastructure and skip the app code you have already written.'],
];
function thrown() {
  const out = h('div', { 'aria-live': 'polite' });
  const show = (i) => { const y = P.systems[i]; store.save((s) => { s.system = i; }); out.replaceChildren(h('p', { class: 'sys-what' }, y.what), h('ol', { class: 'partsline' }, y.parts.map((p) => { const b = builds.find((k) => k.slug === p.project); return h('li', { class: b && !openIn(b) ? 'done' : '' }, h('p', {}, h('b', {}, p.part), `: ${p.does}`), h('p', { class: 'names' }, `Terms you will hear: ${p.names}. `, b && h('a', { href: `#/b/${b.slug}` }, `Build it in ${b.title}`))); }))); };
  const at = P.systems[store.get().system] ? store.get().system : 0;
  show(at);
  return h('section', { class: 'thrown' }, h('h2', {}, 'How real AI systems fit together'), h('p', { class: 'muted' }, 'Pick a real product below to see what lives it is made of, and which project teaches you to build each part.'), h('fieldset', { class: 'seg' }, h('legend', { class: 'sr' }, 'System'), h('div', {}, P.systems.map((y, i) => h('label', {}, h('input', { type: 'radio', name: 'system', checked: i === at, onchange: () => show(i) }), h('span', {}, y.name))))), out);
}
function askBox() {
  const q = h('input', { type: 'text', id: 'askhome', placeholder: 'e.g. RAG vs fine-tuning' });
  return h('form', { class: 'askbox', onsubmit: (e) => { e.preventDefault(); openTutor(q.value || 'What is the difference between RAG and fine-tuning?'); q.value = ''; } }, h('label', { for: 'askhome' }, 'Stuck on a concept or term? Ask Almanac.'), h('div', { class: 'row' }, q, h('button', { class: 'quiet' }, 'Explain it')));
}
const thumbUrl = (slug) => `/content/media/thumbs/${slug}.svg`;

export function projectsCatalog(main) {
  const st = store.get(), next = nextStep(), n = steps.filter(isBuilt).length, b = next && projectOf(next);
  const activeSlug = (n > 0 || st.lastStep) ? b?.slug : null;
  let filter = 'All', query = '';
  const sections = new Map();
  const filterBtns = new Map();
  const cardsByLevel = new Map();
  const emptyMsg = h('p', { class: 'muted', hidden: true }, 'No projects match that search. Try clearing the filter.');

  const applyFilter = () => {
    const q = query.trim().toLowerCase();
    let visible = 0;
    for (const [k, btn] of filterBtns) { btn.classList.toggle('on', k === filter); btn.setAttribute('aria-pressed', String(k === filter)); }
    for (const [k, sec] of sections) {
      const levelOk = filter === 'All' || k === filter;
      let secCount = 0;
      for (const { el, hay } of cardsByLevel.get(k)) {
        const show = levelOk && (!q || hay.includes(q));
        el.hidden = !show;
        if (show) secCount++;
      }
      sec.hidden = secCount === 0;
      visible += secCount;
    }
    emptyMsg.hidden = visible > 0;
  };

  const search = h('input', { type: 'search', id: 'proj-find', placeholder: 'Filter projects (RAG, tokenizer, agent, inference, eval…)', oninput: (e) => { query = e.target.value; applyFilter(); } });
  const filterBar = h('div', { class: 'lvl-filter', role: 'group', 'aria-label': 'Filter projects by level' },
    ['All', ...LEVELS.map(([name]) => name)].map((lvl) => {
      const cnt = lvl === 'All' ? builds.length : builds.filter((x) => x.level === lvl).length;
      const btn = h('button', { type: 'button', class: `wb-tab${lvl === 'All' ? ' on' : ''}`, 'aria-pressed': String(lvl === 'All'), onclick: () => { filter = lvl; applyFilter(); } }, lvl, h('span', { class: 'tg-cnt' }, `${cnt}`));
      filterBtns.set(lvl, btn);
      return btn;
    }));

  const ladder = h('div', { class: 'proj-ladder' }, LEVELS.map(([name, say]) => {
    const items = builds.filter((x) => x.level === name);
    const list = [];
    const grid = h('div', { class: 'proj-grid' }, items.map((x) => {
      const d = doneIn(x), all = x.steps.length, gs = stagesOf(x).length, isActive = x.slug === activeSlug && d < all, isDone = d === all;
      const badge = isDone ? 'Built' : isActive ? (d ? `${d}/${all} built` : 'Up next') : d ? `${d}/${all} built` : gs > 2 ? `${gs} stages · ${all} parts` : `${all} parts`;
      const num = String(x.n).padStart(2, '0');
      const card = h('a', { href: `#/b/${x.slug}`, class: `proj-card${isDone ? ' done' : isActive ? ' active' : ''}` },
        h('div', { class: 'pc-thumb' },
          h('img', { src: thumbUrl(x.slug), alt: '', width: '640', height: '360', loading: 'lazy', decoding: 'async' })),
        h('div', { class: 'pc-body' },
          h('div', { class: 'pc-top' }, h('span', { class: 'pc-num' }, num), h('span', { class: `pc-badge${isDone ? ' ok' : isActive ? ' on' : ''}` }, isDone && icon('check'), badge)),
          h('b', { class: 'pc-title' }, x.title),
          h('p', { class: 'pc-teaches' }, x.teaches),
          d > 0 && !isDone && h('div', { class: 'bn-bar-track pc-prog', 'aria-hidden': 'true' }, h('i', { style: `width:${Math.round((d / all) * 100)}%` }))));
      list.push({ el: card, hay: `${x.title} ${x.teaches} ${x.summary || ''} ${x.level}`.toLowerCase() });
      return card;
    }));
    cardsByLevel.set(name, list);
    const sec = h('section', { class: 'lvl-sec' },
      h('div', { class: 'lvl-head' },
        h('div', {},
          h('div', { class: 'lvl-title-row' }, h('h2', {}, name), h('span', { class: 'lvl-cnt' }, `${items.length} project${items.length === 1 ? '' : 's'}`)),
          h('p', {}, say))),
      grid);
    sections.set(name, sec);
    return sec;
  }));

  const completedCount = builds.filter((x) => doneIn(x) === x.steps.length).length;
  main.replaceChildren(h('div', { class: 'home hub-page' },
    h('header', { class: 'hub-head' },
      h('div', {},
        h('h1', {}, 'Projects'),
        h('p', { class: 'muted' }, `${builds.length} runnable Python projects (${steps.length} interactive steps) with full codebases.${completedCount ? ` ${completedCount} completed.` : ''}`)),
      h('nav', { class: 'hub-tabs', 'aria-label': 'Projects sections' },
        h('a', { href: '#/projects', class: 'hub-tab on', 'aria-current': 'page' }, icon('folder'), `Catalog (${builds.length})`),
        h('a', { href: '#/playground', class: 'hub-tab' }, icon('terminal'), 'Playground'))),
    h('div', { class: 'cat-controls' },
      h('label', { for: 'proj-find', class: 'sr' }, 'Filter projects'),
      search,
      filterBar),
    emptyMsg,
    ladder,
    h('details', { class: 'bn-arch' },
      h('summary', {}, 'How 9 real AI systems fit together'),
      h('div', { class: 'bn-arch-body' }, thrown()))));
}

const TOPICS = [
  { label: 'Foundations', parts: ['Foundations'], projs: ['first-program', 'tokenizer', 'language-model', 'neural-net', 'attention'] },
  { label: 'Prompting', parts: ['Working with models'], projs: ['chat-client', 'extractor', 'sorter', 'prompt-lab', 'image-search', 'image-maker', 'voice-agent'] },
  { label: 'Retrieval', parts: ['Retrieval'], projs: ['vector-database', 'recommender', 'contexttrace', 'document-pipeline', 'sql-analyst'] },
  { label: 'Agents', parts: ['Agents'], projs: ['coding-agent', 'mcp-server', 'memory-agent', 'research-agents', 'browser-agent', 'agent-harness', 'support-desk'] },
  { label: 'Evaluation', parts: ['Evaluation', 'Adapting models'], projs: ['eval-lab', 'fine-tuning'] },
  { label: 'Production', parts: ['Serving models', 'Production'], projs: ['llm-gateway', 'guardrails', 'shipping', 'inference-server', 'monitoring', 'ai-platform'] },
];

const topicList = (rows) => h('dl', { class: 'bn-kv bn-topics' },
  rows.map((r) => h('div', {}, h('dt', {}, r.label), h('dd', {}, `${r.hit} / ${r.tot}`))));

export function home(main) {
  const st = store.get();
  const builtCount = steps.filter(isBuilt).length;
  const readSlugs = Object.keys(st.read || {}).filter((k) => st.read[k]);
  const readChapters = M.chapters.filter((c) => readSlugs.includes(c.slug));
  const metCount = Object.keys(st.met || {}).length;
  const cardList = Object.values(st.cards || {});
  const dueCount = cardList.filter((c) => c.due <= Date.now()).length;
  const knowCount = Object.values(st.know || {}).filter(Boolean).length;
  const inProgress = builds.filter((x) => { const d = doneIn(x); return d > 0 && d < x.steps.length; });
  const completed = builds.filter((x) => doneIn(x) === x.steps.length);
  const rawNext = nextStep();
  const next = (rawNext && doneIn(projectOf(rawNext)) > 0) ? rawNext : (inProgress[0] ? openIn(inProgress[0]) : rawNext);
  const curProj = next && projectOf(next);
  const nextChapter = M.chapters.find((c) => !st.read?.[c.slug]) || M.chapters[0];
  const isReturning = builtCount > 0 || readChapters.length > 0;

  const totalUnits = steps.length + M.chapters.length;
  const doneUnits = builtCount + readChapters.length;
  const overallPct = Math.round((doneUnits / Math.max(1, totalUnits)) * 100);

  const topicRows = TOPICS.map((ax) => {
    const axSteps = steps.filter((s) => ax.projs.includes(s.project));
    const axChs = M.chapters.filter((c) => ax.parts.includes(c.part));
    const tot = axSteps.length + axChs.length;
    const hit = axSteps.filter(isBuilt).length + axChs.filter((c) => st.read?.[c.slug]).length;
    return { label: ax.label, hit, tot };
  });

  // ---------- Card 1 (Top Left): Progress and topic counts ----------
  const nextGoalHref = isReturning && next ? link(next) : '#/b/tokenizer';
  const nextGoalText = isReturning && next && curProj
    ? `Up next: ${next.title}`
    : 'Start Tokenizer from scratch';

  const overviewCard = h('section', { class: 'bn-card bn-overview' },
    h('div', { class: 'bn-head' },
      h('h2', {}, 'Your progress'),
      h('span', { class: 'bn-meta' }, `${builds.length} projects · ${M.chapters.length} chapters`)),
    h('div', { class: 'bn-ov-body' },
      h('div', { class: 'bn-ov-left' },
        h('div', { class: 'bn-ov-top' },
          h('div', {},
            h('span', { class: 'bn-sub' }, 'Overall progress'),
            h('div', { class: 'bn-big' }, h('strong', {}, `${overallPct}%`), h('span', {}, 'Completed'))),
          doneUnits > 0 && h('span', { class: 'bn-pill live' }, `${doneUnits} done`)),
        h('dl', { class: 'bn-kv' },
          h('div', {}, h('dt', {}, 'Projects completed'), h('dd', {}, `${completed.length} / ${builds.length}`)),
          h('div', {}, h('dt', {}, 'Theory chapters read'), h('dd', {}, `${readChapters.length} / ${M.chapters.length}`)),
          h('div', {}, h('dt', {}, 'Terms explored'), h('dd', {}, `${metCount} / ${P.terms.length}`))),
        h('a', { class: 'bn-goal', href: nextGoalHref },
          h('span', { class: 'bn-goal-txt' }, nextGoalText),
          icon('right', 'end'))),
      h('div', {}, h('span', { class: 'bn-sub' }, 'Lessons and chapters by topic'), topicList(topicRows))));

  // ---------- Card 2 (Top Right): 2x2 Quick Start / Workspace Tiles ----------
  const tok = builds.find((x) => x.slug === 'tokenizer');
  const fp = builds.find((x) => x.slug === 'first-program');
  const tiles = isReturning && curProj
    ? [
        { title: curProj.title, sub: `${doneIn(curProj)}/${curProj.steps.length} parts built`, href: next ? link(next) : `#/b/${curProj.slug}`, img: thumbUrl(curProj.slug) },
        { title: nextChapter.title, sub: `Theory · ${nextChapter.minutes} min`, href: `#/c/${nextChapter.slug}`, img: '/content/media/thumbs/theory-foundations.svg' },
        { title: dueCount > 0 ? `${dueCount} due` : 'Terms', sub: dueCount > 0 ? 'Review session' : `${metCount}/${P.terms.length} explored`, href: dueCount > 0 ? '#/review' : '#/terms', img: '/content/media/thumbs/eval-lab.svg' },
      ]
    : [
        { title: 'Tokenizer', sub: `${tok?.steps.length || 10} parts · Know Python`, href: '#/b/tokenizer', img: '/content/media/thumbs/tokenizer.svg' },
        { title: 'Python basics', sub: `${fp?.steps.length || 6} parts · New to coding`, href: '#/b/first-program', img: '/content/media/thumbs/first-program.svg' },
        { title: 'Foundations', sub: 'Chapter 1 · Theory first', href: '#/c/the-job', img: '/content/media/thumbs/theory-foundations.svg' },
      ];

  const tilesCard = h('section', { class: 'bn-card bn-tiles-card' },
    h('div', { class: 'bn-head' },
      h('h2', {}, isReturning ? 'Workspace' : 'Start here'),
      h('a', { class: 'bn-more', href: '#/projects' }, 'See all')),
    h('div', { class: 'bn-tiles' },
      ...tiles.map((t) => h('a', { class: 'bn-tile has-img', href: t.href },
        h('img', { src: t.img, alt: '', width: '640', height: '360', loading: 'lazy', decoding: 'async' }),
        h('b', {}, t.title),
        h('span', {}, t.sub))),
      h('a', { class: 'bn-tile neutral', href: '#/projects' },
        h('b', {}, `All ${builds.length} projects`))));

  // ---------- Card 3 (Bottom Left): Activity / Recommended First Steps ----------
  const rowBadge = (cls, text) => h('span', { class: `bn-st ${cls}` }, h('i', { 'aria-hidden': 'true' }), text);
  const activityRows = [];
  if (isReturning) {
    for (const x of inProgress.slice(0, 3)) {
      const d = doneIn(x), all = x.steps.length, nx = openIn(x);
      activityRows.push({
        href: nx ? link(nx) : `#/b/${x.slug}`,
        mark: String(x.n).padStart(2, '0'),
        title: x.title,
        status: rowBadge('prog', 'In progress'),
        metric: `${d}/${all} parts`,
        kind: x.level,
      });
    }
    for (const x of completed.slice(0, 2)) {
      activityRows.push({
        href: `#/b/${x.slug}/scratch`,
        mark: String(x.n).padStart(2, '0'),
        title: x.title,
        status: rowBadge('done', 'Built'),
        metric: `${x.steps.length}/${x.steps.length} parts`,
        kind: 'Rebuild',
      });
    }
    for (const c of readChapters.slice(-2).reverse()) {
      activityRows.push({
        href: `#/c/${c.slug}`,
        mark: 'Ch',
        title: c.title,
        status: rowBadge('done', 'Read'),
        metric: `${c.minutes} min`,
        kind: c.part,
      });
    }
  }
  if (!activityRows.length) {
    const starterList = ['tokenizer', 'language-model', 'attention'].map((sl) => builds.find((x) => x.slug === sl)).filter(Boolean);
    for (const x of starterList) {
      activityRows.push({
        href: `#/b/${x.slug}`,
        mark: String(x.n).padStart(2, '0'),
        title: x.title,
        status: rowBadge('idle', 'Ready'),
        metric: `0/${x.steps.length} parts`,
        kind: x.level,
      });
    }
    const ch1 = M.chapters[0];
    if (ch1) {
      activityRows.push({
        href: `#/c/${ch1.slug}`,
        mark: '01',
        title: ch1.title,
        status: rowBadge('idle', 'Unread'),
        metric: `${ch1.minutes} min`,
        kind: ch1.part,
      });
    }
  }

  const activityCard = h('section', { class: 'bn-card bn-table-card' },
    h('div', { class: 'bn-head' },
      h('h2', {}, isReturning ? 'Recent activity' : 'First steps'),
      h('a', { class: 'bn-more', href: '#/projects' }, 'See all')),
    h('div', { class: 'bn-rows' }, activityRows.slice(0, 5).map((r) =>
      h('a', { class: 'bn-row', href: r.href },
        h('span', { class: 'bn-row-name' }, h('span', { class: 'bn-av', 'aria-hidden': 'true' }, r.mark), h('b', {}, r.title)),
        r.status,
        h('span', { class: 'bn-row-num' }, r.metric),
        h('span', { class: 'bn-row-kind' }, r.kind)))));

  // ---------- Card 4 (Bottom Right): Track Progress Bars ----------
  const pctOf = (a, b) => Math.round((a / Math.max(1, b)) * 100);
  const trackBars = [
    { icon: 'code', label: 'Hands-on code', pct: pctOf(builtCount, steps.length), href: '#/projects' },
    { icon: 'book', label: 'Theory chapters', pct: pctOf(readChapters.length, M.chapters.length), href: '#/theory' },
    { icon: 'tag', label: 'Glossary terms', pct: pctOf(metCount, P.terms.length), href: '#/terms' },
    { icon: 'map', label: 'Skill roadmap', pct: pctOf(knowCount, 147), href: '#/roadmap' },
  ];

  const progressCard = h('section', { class: 'bn-card bn-bars-card' },
    h('div', { class: 'bn-head' },
      h('h2', {}, 'By area'),
      h('a', { class: 'bn-more', href: '#/roadmap' }, 'Roadmap')),
    h('div', { class: 'bn-bars' }, trackBars.map((tb) =>
      h('a', { class: 'bn-bar-row', href: tb.href },
        h('span', { class: 'bn-bar-lbl' }, icon(tb.icon), tb.label),
        h('span', { class: 'bn-bar-track', 'aria-hidden': 'true' }, h('i', { style: `width:${tb.pct}%` })),
        h('span', { class: 'bn-bar-pct' }, `${tb.pct}%`)))),
    h('a', { class: 'bn-full-btn', href: dueCount > 0 ? '#/review' : '#/roadmap' },
      dueCount > 0 ? `Start review (${dueCount} due)` : 'View skill roadmap'));

  // ---------- Card 5 (Full Width): GitHub-style Activity Heatmap ----------
  const actMap = activityMap(st);
  const act = activityStats(actMap, Date.now(), 52);
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const fmtDay = (d) => `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
  const fmtBreakdown = (entry) => {
    if (!entry) return '';
    const bits = [
      entry.lessons && `${entry.lessons} lesson${entry.lessons === 1 ? '' : 's'}`,
      entry.chapters && `${entry.chapters} chapter${entry.chapters === 1 ? '' : 's'}`,
      entry.quizzes && `${entry.quizzes} quiz${entry.quizzes === 1 ? '' : 'zes'}`,
      entry.cards && `${entry.cards} card${entry.cards === 1 ? '' : 's'}`,
      entry.terms && `${entry.terms} term${entry.terms === 1 ? '' : 's'}`,
    ].filter(Boolean);
    return bits.length ? ` · ${bits.join(' · ')}` : '';
  };
  const dayText = (cell) => {
    const label = fmtDay(cell.date);
    if (!cell.count) return `${label}: no activity`;
    return `${label}: ${cell.count} activit${cell.count === 1 ? 'y' : 'ies'}${fmtBreakdown(cell.entry)}`;
  };
  const defaultReadout = act.today > 0
    ? `Today: ${act.today} activit${act.today === 1 ? 'y' : 'ies'}${fmtBreakdown(actMap.get(act.todayKey))}`
    : act.total > 0
      ? `${act.activeDays} active day${act.activeDays === 1 ? '' : 's'} in the past year · hover or click any square to inspect`
      : 'Complete a lesson, chapter, quiz, or review card to fill in the first square';

  const readout = h('span', { class: 'hm-readout', 'aria-live': 'polite' }, defaultReadout);
  let pinned = null;
  const showCell = (cell) => { readout.textContent = dayText(cell); };
  const resetReadout = () => { readout.textContent = pinned ? dayText(pinned) : defaultReadout; };

  // Compute month labels positioned at the first week column where each new month appears.
  const monthLabels = [];
  let prevM = -1;
  act.weeks.forEach((days, w) => {
    const firstValid = days.find((d) => !d.future) || days[0];
    const m = firstValid.date.getMonth();
    if (m !== prevM) {
      if (!(w === 1 && monthLabels.length)) monthLabels.push({ w, label: MONTHS[m] });
      prevM = m;
    }
  });
  const monthRow = h('div', { class: 'hm-months', style: `--cols:${act.weeks.length}` },
    monthLabels.map(({ w, label }) => h('span', { style: `grid-column:${w + 1}` }, label)));

  const cells = [];
  for (let w = 0; w < act.weeks.length; w++) {
    for (let d = 0; d < 7; d++) {
      const cell = act.weeks[w][d];
      if (cell.future) {
        cells.push(h('span', { class: 'hm-cell future', 'aria-hidden': 'true' }));
        continue;
      }
      const txt = dayText(cell);
      const btn = h('button', {
        type: 'button',
        class: `hm-cell${cell.isToday ? ' today' : ''}`,
        'data-lvl': String(cell.level),
        title: txt,
        'aria-label': txt,
        onmouseenter: () => showCell(cell),
        onfocus: () => showCell(cell),
        onmouseleave: resetReadout,
        onblur: resetReadout,
        onclick: () => {
          const same = pinned === cell;
          pinned = same ? null : cell;
          gridEl.querySelectorAll('.hm-cell.sel').forEach((x) => x.classList.remove('sel'));
          if (!same) btn.classList.add('sel');
          resetReadout();
        },
      });
      cells.push(btn);
    }
  }
  const gridEl = h('div', { class: 'hm-grid', style: `--cols:${act.weeks.length}` }, cells);
  const scroller = h('div', { class: 'hm-scroll' },
    h('div', { class: 'hm-inner' },
      h('div', { class: 'hm-top-row' }, h('span', { class: 'hm-gutter', 'aria-hidden': 'true' }), monthRow),
      h('div', { class: 'hm-body-row' },
        h('div', { class: 'hm-days', 'aria-hidden': 'true' },
          h('span', {}, ''), h('span', {}, 'Mon'), h('span', {}, ''), h('span', {}, 'Wed'), h('span', {}, ''), h('span', {}, 'Fri'), h('span', {}, '')),
        gridEl)));
  requestAnimationFrame(() => { if (scroller.isConnected) scroller.scrollLeft = scroller.scrollWidth; });

  const heatmapCard = h('section', { class: 'bn-card bn-heatmap-card', 'aria-label': 'Learning activity' },
    h('div', { class: 'bn-head hm-head' },
      h('div', { class: 'hm-title-wrap' },
        h('h2', {}, 'Activity'),
        h('span', { class: 'bn-meta' }, `${act.total} activit${act.total === 1 ? 'y' : 'ies'} in the last year`)),
      h('div', { class: 'hm-stats' },
        h('span', { class: `bn-pill${act.currentStreak > 0 ? ' live' : ''}` }, act.currentStreak > 0 ? `${act.currentStreak}-day streak` : '0-day streak'),
        h('span', { class: 'bn-meta' }, `Best: ${act.longestStreak}d`))),
    scroller,
    h('div', { class: 'hm-foot' },
      readout,
      h('div', { class: 'hm-legend', 'aria-hidden': 'true' },
        h('span', {}, 'Less'),
        ...[0, 1, 2, 3, 4].map((lvl) => h('i', { class: 'hm-swatch', 'data-lvl': String(lvl) })),
        h('span', {}, 'More'))));

  // ---------- Quiet bottom disclosure for System Architecture ----------
  const archFooter = h('details', { class: 'bn-arch' },
    h('summary', {}, 'Explore system architecture & how 9 real AI products fit together'),
    h('div', { class: 'bn-arch-body' },
      h('div', { class: 'home-diag' }, drawings(places.home)),
      thrown()));

  main.replaceChildren(h('div', { class: 'home bn-dash' },
    h('div', { class: 'bn-grid' },
      overviewCard,
      tilesCard,
      activityCard,
      progressCard),
    heatmapCard,
    archFooter));
}
