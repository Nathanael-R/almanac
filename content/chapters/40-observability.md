---
title: Observability
part: Production
minutes: 12
summary: When someone says "it gave a weird answer yesterday", be able to find it and explain it.
book: 10:465-472
terms: monitoring observability traces logs metrics drift
---
## Trace the whole request

A **trace** is one user request. **Spans** are the steps inside it.

```text One slow answer, explained
answer_question                     6.8 s   $0.021
├─ rewrite_query      small model   0.6 s   180 in, 22 out
├─ retrieve           postgres      0.1 s   40 candidates
├─ rerank             reranker      0.4 s   40 → 5
├─ generate           large model   5.5 s   6,210 in (4,900 cached), 390 out
└─ check_citations    code          0.0 s   pass
```

With this, "it is slow" becomes "generation takes 80% of the time".

## What to record on a model span

Model and exact version, prompt version, settings, input, output, tokens (including cached), cost, time to first token, total time, stop reason, tool calls, retries, user and feature IDs, and later any feedback and scores. OpenTelemetry has shared names for generative AI attributes, so you are not tied to one vendor.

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

## Three dashboards

1. **Health**: errors by type, latency at the 50th, 95th and 99th percentiles, rate-limit use.
2. **Money**: cost by feature, customer and model. Cost per successful task.
3. **Quality**: judge scores on a sample, refusal rate, no-result rate, feedback, tool errors.

Quality can collapse while health looks perfect. A broken retriever returns HTTP 200 and a polite wrong answer.

## Alerts worth waking up for

Error rate, 95th percentile latency, money per hour, and a sudden change in answer length, refusals or empty retrievals. The last group catches silent failures. Send slow drift to a weekly review, not to a pager.

## Drift

Things change without you deploying: users ask new kinds of question, documents age, a provider updates a model. Run your evaluation set nightly against production, and compare this week's topics with last month's.

```note pitfall Traces hold private data
Prompts contain whatever people typed. Remove personal data before storing, restrict access, set a deletion date, and include traces when someone asks for their data to be deleted.
```

## From complaint to cause in five minutes

"The assistant told my customer the wrong notice period." Practise this path until it is boring:

1. **Find the run.** The customer's id and the time. Or the short code shown under each answer ("ref 7F3K"). That code costs an hour to build and saves hundreds.
2. **Read the final answer and its sources.** It cites "HR handbook, section 4".
3. **Open the retrieve step.** Section 4 is from the 2024 version. The 2026 one was ranked eighth.
4. **Open the generate step.** Five passages were sent. The right one was not among them.
5. **Ask how common it is.** One query: runs in the last 30 days that cited a document with a newer version. 212.
6. **Fix the cause** (hide replaced versions), add the case, and write to the 212 if it matters.

Step 5 is what separates observability from logging. You can ask a question you had not planned.

## Questions your traces must answer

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

One tenant, one release: a broken filter for `globex` in `r14`. In an overall average it would be a small bump. **Group by everything you can**: release, tenant, feature, model, language, input size.

## Sampling

Keep all the *numbers* for all requests, since they are small. Keep full *texts* for: every error, every thumbs-down, every very slow or expensive run, every run of a new release, and a random 5% of the rest. The random part matters. If you only keep the bad ones, you no longer know what normal looks like.

Decide at the *end* of the request (tail sampling), because only then do you know that it was slow.

## Quality as a time series

Each day, let judges score 200 random answers and plot the share that passes, with its uncertainty. One day's dip means little at that size (about ± 4 points at 90%). Three days in a row, or a jump on the day of a release, means something. Next to it, plot things that need no judge: answer length, share of refusals, empty searches, tool errors, follow-up questions. They move first and cost nothing.

## Detecting drift in questions

Embed each day's questions and compare them with last month's. Two cheap signals: the average distance to the nearest *known* topic group, and the share of questions far from every group. When it rises, read 30 of the strangest. Typically you find a new product, a new group of users, or an attack.

## What not to log

Keys, full card numbers, passwords people paste, health details. Mask before the data leaves the process, not in the tracing tool. Give texts a shorter life (30 days) than numbers (a year). Record who *looks* at conversations. And test deletion: search the trace store for a deleted user's id.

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
