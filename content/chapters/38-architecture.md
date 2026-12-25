---
title: Architecture of a production AI app
part: Production
minutes: 10
summary: The reference diagram, piece by piece, with a reason for adding each one and a reason to wait.
book: 10:449-474
terms: architecture guardrails gateway router caches orchestration context
---
## Grow into it

Start with the smallest thing that works, and add a part when a real problem demands it.

```flow The full picture
Client -> API | auth, rate limits -> Input checks -> Context builder | retrieval, history, user data -> Gateway | routing, retries, budgets -> Model -> Output checks -> Client
Queue | slow jobs -> Workers -> Postgres | documents, chunks, state -> Object storage | original files
Traces | every step -> Evaluation | offline and live -> Dashboards and alerts
```

| Part | Add it when |
|---|---|
| Retrieval | Answers need your data |
| Input and output checks | Strangers use it, or mistakes cost something |
| Gateway | More than one model, team or key |
| Cache | You see repeated work in the traces |
| Queue and workers | Anything takes more than a few seconds |
| Agent loop | Steps cannot be fixed in advance |
| Traces and evaluation | From the first day |

## Guardrails

**Before the model**: size limits, personal-data removal, off-topic or abuse checks.
**After it**: schema, citations, leaked secrets, policy.

Decide what happens on failure: block, correct, retry or hand over to a person. Each check adds delay and false alarms, so measure both. Streaming conflicts with output checks, because you cannot recall a sentence already shown. Common compromises are checking sentence by sentence, or holding back only high-risk answers.

## The gateway

One service through which every model call passes. It holds the keys, applies budgets, retries, falls back, logs and measures. Changing a model then becomes a configuration change. Project 9 builds one.

## Request, stream or job?

| Duration | Pattern |
|---|---|
| Under 2 seconds | Ordinary request |
| 2 to 60 seconds | Stream over server-sent events |
| Longer | Return a job ID, work in the background, notify |

Streams fail in the infrastructure around you: proxies that buffer, load balancers that cut idle connections. Send a small keep-alive message every 15 seconds. Save the result on the server, so that a refreshed page can pick it up again.

```note pitfall Proxy buffering turns live streams into 504 timeouts
An SSE endpoint that streams smoothly on `localhost` often breaks on its first production deploy because Nginx, Envoy, or a cloud WAF buffers responses by default or kills idle connections after 60 seconds. Users stare at a blank spinner for a minute and hit a `504 Gateway Timeout` while your backend keeps paying tokens for a finished reply nobody sees. Send `X-Accel-Buffering: no`, emit keep-alive heartbeats every 15 seconds, and persist partial output server-side.
```

```note contexttrace Turning slow work into a background worker
In a **Document pipeline** ingesting multi-page PDFs, a **Support desk** generating post-ticket summaries, or a multi-tenant **AI platform**, long-running tasks should never block a web request or wait for someone to trigger a script by hand. Return `202 Accepted` with a job ID, write a `"pending"` row, and let dedicated workers claim rows using Postgres's `SELECT ... FOR UPDATE SKIP LOCKED`. Several worker processes can drain the queue safely in parallel without introducing a separate message broker until volume actually demands one.
```

## Data model

Most AI products need roughly these tables: `users`, `documents`, `chunks`, `conversations`, `messages`, `runs` (model, prompt version, tokens, cost, latency), `tool_calls`, `feedback`, `eval_cases` and `eval_results`. If `runs` exists from the start, half the questions in later chapters are one SQL query away.

## The same product at three sizes

**Ten users, one developer.** One web app, one Postgres, one provider. Traces are rows in a table. Indexing is a background task. You deploy with one command. This is *correct*, not amateurish.

**A thousand users, a team.** The worker is separate. Object storage. A thin module through which all model calls pass. Evaluation in the build. Dashboards. Feature flags. Tenant ids in every table from the beginning, since adding them later is a painful month.

**A hundred thousand users, several teams.** The module becomes a gateway service. Read replicas or a separate search system, if measured. Queues per kind of work. A platform team owns the gateway and evaluation tools, product teams own prompts and cases.

Each move was caused by a pain somebody could measure. In interviews and at work, start at the first size and say what would make you leave it.

## Following a request with failures in mind

Draw your system as boxes, then ask four questions of every arrow: What if it is **slow**? What if it **fails**? What if it happens **twice**? What if the answer is **wrong but looks fine**? The last is the question that ordinary architecture reviews forget and that AI systems most need.

| Arrow | Slow | Fails | Twice | Wrong but fine-looking |
|---|---|---|---|---|
| App → search | Time limit, fewer candidates | Answer without sources? No: say so | Harmless | Empty or old results. Alert on the empty rate |
| App → model | Stream, limit | Retry, fall back | Costs money only | Citations, checks, sampling |
| Agent → payment | Say "in progress" | State unknown: ask, do not repeat | Idempotency key | Limits and approval |
| Worker → embedder | Queue grows | Retry later | Upsert by hash | Wrong model version. Store its name |

## A schema to begin with

```sql Enough to answer almost any question later
CREATE TABLE runs (
  id uuid PRIMARY KEY, tenant_id uuid NOT NULL, user_id uuid, conversation_id uuid,
  feature text NOT NULL, release text NOT NULL, status text NOT NULL,
  started_at timestamptz NOT NULL, ended_at timestamptz,
  input_tokens int, cached_tokens int, output_tokens int, cost_usd numeric(12,6)
);
CREATE TABLE steps (
  run_id uuid REFERENCES runs(id) ON DELETE CASCADE, n int,
  kind text NOT NULL,                       -- 'model' | 'tool' | 'retrieve' | 'check'
  name text NOT NULL, model text, prompt_version text,
  input_ref text, output_ref text,          -- large texts live in object storage
  ms int, error text, PRIMARY KEY (run_id, n)
);
CREATE INDEX ON runs (tenant_id, started_at DESC);
CREATE INDEX ON runs (release, feature);
```

"What did version 14 cost for customer X, and how often did a check fail?" is now one query.

## Guardrails without theatre

A guardrail needs four numbers, or it is decoration: what share of bad cases it catches, what share of good ones it blocks, how much delay it adds, and what happens when it is down itself (let through or block?).

```python run What a chain of filters does to honest users
checks = {"toxicity": (0.90, 0.010), "injection": (0.80, 0.020), "off-topic": (0.70, 0.030), "personal data": (0.95, 0.015)}
good = 1.0
for name, (catches, blocks_good) in checks.items():
    good *= 1 - blocks_good
    print(f"+ {name:13s} honest requests blocked so far: {1 - good:.1%}")
print(f"at 50,000 requests a day that is {50000 * (1 - good):,.0f} annoyed people")
```

Every filter sounds harmless alone. Prefer making bad outcomes *impossible* (rights, limits, approval) and use filters for what is left. Run them in parallel with the model, not in front of it, and hold back the answer only if one objects.

## Build or buy

| Usually buy | Usually build |
|---|---|
| Models, embeddings, OCR, speech | Your context: what goes in the prompt and why |
| Tracing storage and viewer | Your evaluation cases and graders |
| Sign-in, payments, queues | Tools for your own systems |
| Vector index (Postgres counts) | The workflow your customers pay for |

Buy what is the same for everyone, build what makes you different. For anything you buy, write down how you would leave.

```note production Boring Postgres stacks vs specialised orchestration
Early and mid-scale AI products run cleanly on Postgres (`pgvector` plus `FOR UPDATE SKIP LOCKED` or `pgmq`), Redis/Valkey for rate limits, and a thin internal model wrapper — one operational surface to monitor and back up. Add specialised vector databases (`Qdrant`, `Turbopuffer`, `Elasticsearch`), durable workflow engines (`Temporal`, `Inngest`, `Trigger.dev`), or standalone gateways only when measured limits — like 10M+ chunks or multi-hour resumable agents — justify the extra moving parts.
```

## Decision records

For each larger choice, half a page: situation, options, decision, *what would make us change our mind*. "Postgres for vectors. Reconsider above 5 million chunks or when p95 of filtered search passes 200 ms." In a year, someone will ask why. It will probably be you.

```quiz
Q: When should you add a queue?
- Always, from the start
+ When work takes longer than a request should
- Only at one million users
> Long work inside a request leads to timeouts, lost results and repeated effort. Until you have it, keep things simple.

Q: What is the main benefit of a gateway?
+ Keys, budgets, routing and logs live in one place
- It makes models smarter
- It replaces evaluation
> Without it, every service repeats that logic slightly differently.

Q: Which question about an arrow in the diagram is special to AI systems?
- What if it is slow?
- What if it fails?
+ What if the answer is wrong but looks fine?
> Ordinary monitoring sees slowness and errors. Plausible wrong content needs its own checks.

Q: Four filters each block 1 to 3% of honest requests. Together they block about…
- 1.9%, the average
- 3%, the largest
+ 7%
> Small losses add up. Measure the chain, not only each part.
```
