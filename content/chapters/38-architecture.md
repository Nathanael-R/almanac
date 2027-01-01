---
title: Architecture of a production AI app
part: Production
minutes: 13
summary: The reference diagram, piece by piece, with a reason for adding each one and a reason to wait.
book: 10:449-474
terms: architecture guardrails gateway router caches orchestration context
---
You can now search, call tools, evaluate and calculate the cost. Each part works on its own. But where does each of them live? What does the browser talk to? What happens to a task that takes ten minutes? This chapter puts the parts into one picture. More important, it tells you which of them you do *not* need yet.

After this chapter you can:

- draw a complete AI product, and give a reason for each box
- say which size your product has now, and what would make you change it
- choose between a normal request, a stream and a background job
- check a design by asking the same four questions of every arrow

You need the main ideas of the chapters before: [RAG](#/c/rag), [tools](#/c/tool-use), [evaluation](#/c/evaluation) and [cost](#/c/cost-and-latency).

## Grow into it

Here is the full picture. Read the first line from left to right: it is the path of a single question. The second line shows what happens in the background, and the third what is recorded along the way.

```flow The full picture
Client -> API | auth, rate limits -> Input checks -> Context builder | retrieval, history, user data -> Gateway | routing, retries, budgets -> Model -> Output checks -> Client
Queue | slow jobs -> Workers -> Postgres | documents, chunks, state -> Object storage | original files
Traces | every step -> Evaluation | offline and live -> Dashboards and alerts
```

It looks like a lot, and it is. Do not build this on the first day. Begin with the smallest thing that works, and add a part when a real problem asks for it. This table tells you which problem calls for which part:

| Part | Add it when |
|---|---|
| Retrieval | Answers need your data |
| Input and output checks | Strangers use it, or mistakes cost something |
| Gateway | More than one model, team or key |
| Cache | You see repeated work in the traces |
| Queue and workers | Anything takes more than a few seconds |
| Agent loop | Steps cannot be fixed in advance |
| Traces and evaluation | From the first day |

Only the last row has no condition. You want to record what happens from the first day, because you cannot go back later and record the past.

## The same product at three sizes

What does "grow into it" look like? Here is one product at three moments of its life.

**Ten users, one developer.** One web application, one Postgres database, one provider. The records are rows in a table. Documents are processed by a simple background task. You release with one command. This is not amateurish. It is *right*.

**A thousand users, a small team.** The background work has its own process. Files have moved into object storage. All calls to a model go through one module of your code. Tests of quality run with every change. And every table has a column that says which customer a row belongs to. Put that one in from the beginning, because adding it later is a painful month.

**A hundred thousand users, several teams.** The module has become a service of its own, the gateway. Search may have moved to a separate system, if somebody has *measured* that this is necessary. One team looks after the shared parts, the others after their products.

Each step was caused by a pain that could be measured. In an interview and at work, begin with the first size, and say what would make you leave it.

## Request, stream or job?

The first decision about any feature is how the user gets the result. It depends on how long the work takes:

| Duration | Pattern |
|---|---|
| Under 2 seconds | Ordinary request |
| 2 to 60 seconds | Stream over server-sent events |
| Longer | Return a job ID, work in the background, notify |

The first row is the web as you know it. In the second, the answer arrives piece by piece, so that nobody stares at an empty page. In the third, you say "I have started, here is your number", and do the work elsewhere. The user may close the page and look again later.

Streams work wonderfully on your own computer and break on the way to the user. Between your server and the browser there are machines that collect the pieces, or close a connection that is silent for a minute. So send a small sign of life every 15 seconds, and save the answer on the server, so that a reloaded page can continue.

```note pitfall Proxy buffering turns live streams into 504 timeouts
An SSE endpoint that streams smoothly on `localhost` often breaks on its first production deploy because Nginx, Envoy, or a cloud WAF buffers responses by default or kills idle connections after 60 seconds. Users stare at a blank spinner for a minute and hit a `504 Gateway Timeout` while your backend keeps paying tokens for a finished reply nobody sees. Send `X-Accel-Buffering: no`, emit keep-alive heartbeats every 15 seconds, and persist partial output server-side.
```

For the third row you need workers that fetch their tasks from a list:

```note contexttrace Turning slow work into a background worker
In a **Document pipeline** ingesting multi-page PDFs, a **Support desk** generating post-ticket summaries, or a multi-tenant **AI platform**, long-running tasks should never block a web request or wait for someone to trigger a script by hand. Return `202 Accepted` with a job ID, write a `"pending"` row, and let dedicated workers claim rows using Postgres's `SELECT ... FOR UPDATE SKIP LOCKED`. Several worker processes can drain the queue safely in parallel without introducing a separate message broker until volume actually demands one.
```

## The gateway

Suppose three of your features call a model. Each has its own key, its own way of repeating a failed call, and its own idea of what to record. Then the provider changes something, and you repair it in three places.

A **gateway** is one place through which every call to a model passes. It holds the keys, watches the budgets, repeats failed calls, switches to another model if one is down, and records everything. Changing the model is then a line in a settings file.

At first a single module in your program is enough. You need a separate service when several teams or several programs use it. [The LLM gateway](#/b/llm-gateway) builds one step by step.

## Guardrails

A model can receive bad input and produce bad output, so there are checks on both sides. They are called **guardrails**.

- **Before the model:** Is the text too long? Does it contain personal data? Is it about something completely different?
- **After the model:** Is the format right? Do the sources exist? Does it contain a secret?

For each check you have to decide what happens when it fails: stop, repair, try again, or pass it to a person. A check without this decision is only half finished.

There is also a conflict with streaming. If the user reads along, a bad sentence is already on the screen when the check finds it, and you cannot take it back. Two compromises are common: check sentence by sentence, or stream only where a mistake would do little harm.

## Guardrails without theatre

It is tempting to add one filter after another, because each sounds sensible. But each also stops some honest people. The program adds four filters. The worst of them wrongly blocks 3 of 100 good requests. How many do all four block together?

```python run What a chain of filters does to honest users
checks = {"toxicity": (0.90, 0.010), "injection": (0.80, 0.020), "off-topic": (0.70, 0.030), "personal data": (0.95, 0.015)}
good = 1.0
for name, (catches, blocks_good) in checks.items():
    good *= 1 - blocks_good
    print(f"+ {name:13s} honest requests blocked so far: {1 - good:.1%}")
print(f"at 50,000 requests a day that is {50000 * (1 - good):,.0f} annoyed people")
```

7.3%. With 50,000 requests a day, this is more than 3,600 people who did nothing wrong and got no answer. No single filter looked harmful.

So know four numbers for each: how many bad cases it catches, how many good ones it blocks, how much time it costs, and what happens if the filter itself is down. Without them it is decoration.

It is better to make bad outcomes *impossible*. If the program has no right to delete, you need no filter against deleting. Use filters for what then remains, and let them run beside the model instead of in front of it, so that nobody waits.

## Data model

All these parts have to remember things. Most AI products get along with about ten tables: `users`, `documents`, `chunks`, `conversations`, `messages`, `runs`, `tool_calls`, `feedback`, `eval_cases` and `eval_results`.

Most of them explain themselves. The one that beginners forget is `runs`. It gets a row for each question that was answered: which model, which version of the prompt, how many tokens, what it cost, how long it took. It seems superfluous, because the answer is already in `messages`.

But if you have it from the beginning, half of the questions in the coming chapters can be answered with one query. If you do not, they cannot be answered at all.

## A schema to begin with

Here is what `runs` can look like, together with the steps inside each run. You do not need to know much SQL to read it. Each line is a column with its type, and `NOT NULL` means that it must be filled in:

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

A question to the assistant is one row in the first table. Searching, calling the model and checking are three rows in the second. Long texts are not stored here. There is only a reference to the place where they are.

"What did version 14 cost for customer X, and how often did a check fail?" Without these tables, that is a week of guessing. With them, it is one query.

## Following a request with failures in mind

You have a drawing with boxes and arrows. How do you find out whether it is any good? Ask four questions of every *arrow*: What if it is **slow**? What if it **fails**? What if it happens **twice**? What if the answer is **wrong but looks fine**?

| Arrow | Slow | Fails | Twice | Wrong but fine-looking |
|---|---|---|---|---|
| App → search | Time limit, fewer candidates | Answer without sources? No: say so | Harmless | Empty or old results. Alert on the empty rate |
| App → model | Stream, limit | Retry, fall back | Costs money only | Citations, checks, sampling |
| Agent → payment | Say "in progress" | State unknown: ask, do not repeat | Idempotency key | Limits and approval |
| Worker → embedder | Queue grows | Retry later | Upsert by hash | Wrong model version. Store its name |

The first three questions are asked in any good review. The fourth is special to AI, and the most important. When a database fails, it reports an error. When a model fails, it writes a polite and well-formed sentence. Nobody notices unless you have planned for it.

Read the row "Agent → payment" once more. If a payment gets no answer, you do not know whether it happened. You must not simply try again. [The next chapter](#/c/reliability) deals with exactly this.

## Build or buy

You do not have to make everything yourself. For most boxes in the picture you can buy something. Which ones should you buy?

| Usually buy | Usually build |
|---|---|
| Models, embeddings, OCR, speech | Your context: what goes in the prompt and why |
| Tracing storage and viewer | Your evaluation cases and graders |
| Sign-in, payments, queues | Tools for your own systems |
| Vector index (Postgres counts) | The workflow your customers pay for |

The rule behind it: buy what is the same for everybody, and build what makes you different. No customer comes to you because of your sign-in page. They come because your product knows their documents and their way of working. And your test cases are something that nobody can sell you, because nobody else knows what "right" means in your house.

For everything you buy, write one sentence about how you would get rid of it again.

```note production Boring Postgres stacks vs specialised orchestration
Early and mid-scale AI products run cleanly on Postgres (`pgvector` plus `FOR UPDATE SKIP LOCKED` or `pgmq`), Redis/Valkey for rate limits, and a thin internal model wrapper: one operational surface to monitor and back up. Add specialised vector databases (`Qdrant`, `Turbopuffer`, `Elasticsearch`), durable workflow engines (`Temporal`, `Inngest`, `Trigger.dev`), or standalone gateways only when measured limits (like 10M+ chunks or multi-hour resumable agents) justify the extra moving parts.
```

## Decision records

While you build, you decide many things, and in a year nobody remembers why. For each larger decision, write half a page: the situation, the possibilities, the decision, and *what would make us change our mind*.

An example: "We use Postgres for the vectors, because we already run it and have 200,000 chunks. We will look again when we have more than 5 million, or when a search with filters takes longer than 200 ms."

The last sentence is the most valuable one. It turns an argument about taste into a number that somebody can check. In a year someone will ask why it is done this way, and it will probably be you.

## What to remember

- Begin with the smallest thing that works, and add a part when a measured problem asks for it.
- Up to two seconds: a request. Up to a minute: a stream. Longer: a job in the background.
- Every filter also stops honest people, and these losses add up.
- Record every run from the first day.
- Ask of every arrow: slow, failed, twice, or wrong but fine-looking?

[The next chapter](#/c/reliability) takes the first three of these questions seriously. To put a whole system together, build [the AI platform](#/b/ai-platform).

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
