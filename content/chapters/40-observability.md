---
title: Observability
part: Production
minutes: 12
summary: When someone says "it gave a weird answer yesterday", be able to find it and explain it.
book: 10:465-472
terms: monitoring observability traces logs metrics drift
---
"Your assistant said something strange to a customer yesterday." You open the server log. It says: `200 OK, 6.8 seconds`. Everything was fine, as far as the server knows. What was the question? Which documents did it find? What did the model really read? If you did not record it, nobody will ever know. This chapter is about being able to answer.

After this chapter you can:

- record a request so that each step can be looked at later
- get from a complaint to its cause in a few minutes
- choose the few numbers and alarms that deserve attention
- keep all this without collecting your users' secrets

You need [the path of a RAG request](#/c/rag): rewrite, search, rank, generate.

## Trace the whole request

Traditional web logs show a single HTTP endpoint returning `200 OK` in 6.8 seconds, which tells you almost nothing when one user question sets off query rewriting, vector search, reranking, prompt assembly, tool calls, and model generation. To understand what actually happened, capture a **trace** for every user request, broken down into nested **spans** for each step inside it:

```text One slow answer, explained
answer_question                     6.8 s   $0.021
├─ rewrite_query      small model   0.6 s   180 in, 22 out
├─ retrieve           postgres      0.1 s   40 candidates
├─ rerank             reranker      0.4 s   40 → 5
├─ generate           large model   5.5 s   6,210 in (4,900 cached), 390 out
└─ check_citations    code          0.0 s   pass
```

That single tree turns a vague bug report ("the app feels sluggish") into an immediate engineering diagnosis: generation accounts for 80% of the latency, cache hits are healthy, and retrieval is already fast. Without traces, teams routinely spend a week optimising a 100 ms database query while a 5.5-second model call goes untouched.

## What to record on a model span

A tree like this is only as useful as what is written on its branches.

A trace is only as useful as the context stamped onto each span. On every model call, record the exact model name and snapshot version, your prompt template version, key generation settings, the actual input and output (appropriately scrubbed), token counts split into input, cached input, and output, estimated dollar cost, time to first token, total latency, stop reason, tool calls, retry count, and the user, tenant, and feature IDs. Leave a hook to attach asynchronous user feedback and judge scores to that same trace ID later.

Where possible, emit those fields using OpenTelemetry's shared GenAI semantic conventions. Sticking to standard attribute names means you can swap tracing backends later without rewriting instrumentation across your whole codebase. Here is the basic structure of a span tree in twenty lines of Python. The part with `with span(...)` at the bottom is what your own code would look like. Each `with` opens a branch and closes it when the block ends:

```python run A tiny tracer
import time, contextlib
spans, depth = [], 0

@contextlib.contextmanager
def span(name, **attrs):
    global depth
    s = {"name": name, "depth": depth, **attrs}
    spans.append(s); depth += 1; start = time.perf_counter()
    try:
        yield s
    except Exception as e:
        s["error"] = repr(e); raise
    finally:
        depth -= 1; s["ms"] = round((time.perf_counter() - start) * 1000)

with span("answer_question", user="u7"):
    with span("retrieve", k=5):
        time.sleep(0.02)
    with span("generate", model="large", prompt="answer@4") as s:
        time.sleep(0.06); s["tokens_out"] = 120
for s in spans:
    print("  " * s["depth"], {k: v for k, v in s.items() if k != "depth"})
```

The output is a small tree: `answer_question` on the outside, and `retrieve` and `generate` inside it. The times of the two inner spans add up to about that of the outer one. So you see at once where the time went.

## From complaint to cause in five minutes

With this you can do what was impossible at the beginning of the chapter.

When a support manager messages you saying `"The assistant told a customer the wrong notice period yesterday"`, finding the exact root cause should feel routine rather than like archaeology. Practise this six-step path until anyone on call can run it in five minutes:

1. **Locate the exact run.** Search by customer ID and timestamp, or even better, print a short reference code under every answer (`"ref 7F3K"`). Adding that tiny code takes an hour to build and saves hundreds of hours of support back-and-forth.
2. **Inspect the final answer and its citations.** You see it cited `"HR handbook, section 4"`.
3. **Open the `retrieve` span.** Section 4 came from an archived 2024 handbook; the updated 2026 version ranked eighth.
4. **Open the `generate` span.** Only the top five chunks were passed to the model, so the correct 2026 text was never even in the prompt.
5. **Measure the blast radius.** Run one ad-hoc query across the last 30 days: how many runs cited a document that already had a newer version? Answer: 212.
6. **Fix and follow through.** Filter superseded versions out of retrieval, add this exact query to your regression eval set, and proactively reach out to affected customers if the impact warrants it.

Step 5 is the real difference between plain logging and genuine observability: you can answer a brand-new question about past production traffic that you never anticipated when you wrote the code.

## Questions your traces must answer

In step 5 you asked a question about thousands of runs at once. This is worth a closer look.

Overall averages are dangerously good at hiding localised disasters. A broken tenant filter or a bad prompt rollout affecting one big customer can look like a harmless 3% wiggle in your global dashboard. Run a quick query across synthetic trace rows to see how fast grouping exposes the culprit. The program invents 3,000 runs and hides one fault in them. Try to name the customer and the version from the output:

```python run Ask your traces
import sqlite3, random
random.seed(2)
db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE runs(id INTEGER, feature TEXT, release TEXT, tenant TEXT, ms INTEGER, cost REAL, chunks INTEGER, stop TEXT)")
for i in range(3000):
    rel = "r14" if i > 1500 else "r13"; ten = random.choice(["acme", "globex", "initech"])
    slow = rel == "r14" and ten == "globex"
    db.execute("INSERT INTO runs VALUES (?,?,?,?,?,?,?,?)", (i, random.choice(["ask", "ask", "summary"]), rel, ten,
        int(random.lognormvariate(8.2 if slow else 7.5, .4)), random.uniform(.01, .03), 0 if slow and random.random() < .3 else 5,
        "max_tokens" if random.random() < .02 else "end_turn"))
def ask(title, sql):
    print(title); [print("  ", *r) for r in db.execute(sql)]
ask("empty searches by release and tenant", "SELECT release, tenant, ROUND(AVG(chunks = 0) * 100, 1) || '%' FROM runs GROUP BY 1, 2 HAVING AVG(chunks = 0) > 0")
ask("average time", "SELECT release, tenant, CAST(AVG(ms) AS INT) || ' ms' FROM runs GROUP BY 1, 2 ORDER BY AVG(ms) DESC LIMIT 2")
ask("answers cut off", "SELECT feature, SUM(stop = 'max_tokens') FROM runs GROUP BY 1")
```

The culprit jumps right out: one tenant (`globex`) on one release (`r14`) is hitting empty retrievals 30% of the time and dragging latency up with it. Inside a single blended average, that regression would barely register. Tag every span with every cheap dimension you can (release, tenant, feature, model, language, and input-size bucket) so you can slice any anomaly in seconds.

## Three dashboards

You cannot ask every question every day. The most important ones belong on a screen.

Conventional web services get away with watching latency, error rates, and CPU. AI products need three distinct views side by side:

1. **Health**: errors broken down by type, latency at the 50th, 95th, and 99th percentiles (split into TTFT and total time), and rate-limit headroom.
2. **Money**: spend broken down by feature, tenant, and model, and, most revealingly, cost per *successful* user task rather than just cost per API call.
3. **Quality**: sampled judge pass rates, refusal rate, empty-retrieval rate, user edits or thumbs-down feedback, and tool error rates.

The third dashboard is the one teams forget until it bites them. In AI systems, quality can collapse completely while every infrastructure monitor stays bright green: a broken retrieval filter still returns HTTP 200 in half a second, paired with a polite, confident, entirely wrong answer.

## Alerts worth waking up for

Nobody looks at a screen at night. For that there are alarms.

Keep your pager strictly reserved for sudden, high-confidence breakage: error-rate spikes, p95 latency jumps, runaway hourly spend (the classic sign of a stuck agent loop), and abrupt shifts in proxy quality signals such as average answer length, refusal rate, or empty-retrieval rate. That final group catches silent failures within minutes instead of days.

Resist paging engineers over gradual quality drift. Slow week-over-week declines belong in a calm weekly review where you have the focus to read transcripts and diagnose root causes properly.

## Quality as a time series

Slow changes need another view: the same number, day after day.

Each day, run your calibrated LLM judge over a random sample of around 200 production answers and plot the pass rate over time with its confidence band. At 200 samples, a single day's wobble of three or four percentage points is ordinary statistical noise. Do not scramble the team over one dip. Three consecutive low days, or a sharp step change on the exact afternoon of a deployment, is a real signal worth investigating immediately.

Right beside that judge chart, plot cheap deterministic metrics that require zero model calls: answer length, refusal share, empty-search rate, tool failure rate, and rapid follow-up rephrasing. They cost nothing to compute across 100% of traffic and almost always twitch hours before a sampled judge metric notices.

## Drift

When that line falls although you have changed nothing, the reason lies outside your code.

Even if you freeze your codebase for three months, an AI system does not stand still. Users discover new ways to phrase questions, your knowledge base ages out of sync with company policy, and model providers update behaviour behind unpinned aliases. To catch drift before customers notice and churn, run your fixed offline evaluation set nightly against your live production stack, and compare this week's incoming question topics against last month's baseline.

```note pitfall Traces hold private data
Every raw prompt contains whatever your users happened to paste into the box: customer names, contracts, passwords, or private notes. Mask sensitive data before storing traces, lock down who on the team can read raw payloads, enforce strict retention windows, and make sure your trace store is wired into user data-deletion workflows.
```

## Detecting drift in questions

The first of those reasons, new questions, can be measured.

Not every drop in quality comes from your code; sometimes the questions themselves change. Embed each day's incoming user queries and compare them against the clusters from last month. Two lightweight metrics tell you a lot: the average distance to the nearest *known* topic cluster, and the share of queries landing far outside every established cluster.

Whenever that outlier share ticks upward, sit down and read 30 of the strangest queries. Almost every time, you will uncover something concrete: a newly launched product your knowledge base does not cover yet, a fresh customer segment using the assistant in an unexpected way, or someone probing your prompts for weaknesses.

```note contexttrace Tail percentiles, drift scores, and change bisection
In **LLM gateway**, `logs.py` (`with_logs`) emits one structured JSON line per request while `metrics.py` (`Metrics.quantile`) tracks p95 and p99 latency cheaply in memory. **Invoice extractor**'s `fieldscore.py` (`by_field` and `all_right`) breaks accuracy down per field so one broken total parser never hides behind a healthy average. When production degrades, **Monitoring**'s `tail.py` (`percentile`) flags tail spikes, `drift.py` (`psi` and `biggest_shift`) spots topic shifts, and `bisect_change.py` (`find_culprit`) pinpoints the offending prompt or config change in logarithmic runs.
```

## Sampling

All this produces a great deal of data. Must you keep everything?

At real production volume, storing the full text of every prompt and retrieved document gets expensive quickly, while numeric telemetry stays tiny. Split the two: keep 100% of the *numbers* (latency, token counts, cost, stop reason, error codes, chunk counts), and sample full *texts* selectively. Always retain full payloads for every error, every user thumbs-down, every unusually slow or expensive run, every run hitting a brand-new release, and a random 5% slice of normal traffic.

Do not skip that random 5%. If you only ever save broken or complained-about traces, you lose your baseline and can no longer tell whether an odd pattern in a failed trace is truly the cause or happens on every healthy run too. Make the retention decision at the *end* of the request (**tail sampling**), because you cannot know a run was slow or threw an error until it finishes.

```note production OpenTelemetry with tail sampling vs logging everything
Shipping 100% of raw prompts and retrieved chunks to a hosted observability vendor (`Datadog`, `LangSmith`, `Braintrust`) can quickly push your telemetry bill close to your model spend while multiplying your PII footprint. Production teams typically instrument once with OpenTelemetry GenAI conventions and route through an OTel Collector using tail sampling, keeping 100% of numeric metrics, errors, and slow runs plus a 5% random payload sample in a self-hosted viewer (`Langfuse`, `Arize Phoenix`) or ClickHouse inside their own VPC.
```

## What not to log

There is one more reason to keep less: what is not stored cannot be stolen.

Treat telemetry pipelines as untrusted by default for raw secrets: never log API keys, full card numbers, pasted passwords, or sensitive health and financial records. Run masking *inside your application process* before spans ever leave the host, rather than relying on the observability vendor to scrub them downstream.

Give raw prompt and response texts a much shorter retention life (say, 30 days) than aggregated metrics (a year), maintain an audit log of which internal staff open raw customer conversations, and verify your deletion path periodically by searching the trace store for a deleted test user's ID to confirm nothing lingered behind.

## What to remember

- Record each request as a tree of steps, with the model, the version of the prompt, tokens, cost and time.
- Give every answer a short code, so that a complaint leads to the right record.
- Always look at groups: version, customer, feature. The average hides the damage.
- Watch the quality too. When a search finds nothing, the server still reports success.
- Keep all numbers and only some texts. Mask personal data before it leaves your program.

You can now see what your system does. [The next chapter](#/c/security) is about people who want it to do something else. To build this, take [the monitoring project](#/b/monitoring).

```quiz
Q: All services are green but users say answers got worse. What was not being watched?
- CPU
+ Quality signals such as judge scores and empty retrievals
- Uptime
> AI failures are often successful requests with bad content.

Q: Why store the prompt version on every call?
+ To connect a change in quality to a change in the prompt
- To save tokens
- For billing
> Without it, you cannot tell which outputs came from which version.

Q: You store only traces with errors and complaints. What do you lose?
+ Knowledge of what normal looks like
- Storage space
- The ability to fix errors
> Without a random sample you cannot say whether something in a bad trace is unusual.

Q: Overall latency rose 6% after a release. What is the most useful next query?
- The average again tomorrow
+ The same number split by tenant, feature and input size
- CPU use
> Small shifts in an average are often a large problem for one group.
```
