---
title: Reliability
part: Production
minutes: 13
summary: Timeouts, retries, fallbacks and idempotency. Your provider will have a bad day. Plan it now.
book: 10:456-460
terms: gateway fallback reliability rate limit retry
---
Your product answers well, and [the drawing](#/c/architecture) looks tidy. Then, on a Tuesday, the provider is slow for ten minutes. Every page hangs, every part of your program tries again and again, and at the end a customer has received the same refund twice. None of this was the provider's plan, and all of it can be prevented. This chapter shows how.

After this chapter you can:

- set time limits that fit together
- repeat failed calls without making things worse
- make an action safe, even if it is sent twice
- say how reliable your system can be at best, and what to improve first

You need to know how [a call to a model](#/c/model-apis) works, and what a status code such as 429 or 503 is.

## Assume failure

In a single API call, 99.5% reliability feels almost invisible. In an AI workflow, failures compound fast: an agent that makes 20 sequential model and tool calls at 99.5% reliability per step will hit an error in roughly one task out of ten. Add rate limits, brief provider brownouts, and stalled token streams, and failure stops being an edge case: recovering cleanly is a core part of the feature. Experiment with how retries behave under load in the lab below:

```lab backoff
```

## Timeouts

The most common failure is not an error message. It is silence.

A single flat 60-second HTTP timeout is a poor fit for streaming language models. If a server refuses a connection, you want to know in three seconds, not a minute; conversely, a long document summary streaming briskly at 40 tokens a second may legitimately run for 45 seconds without anything being wrong.

Set four distinct clocks: **connect timeout** (a few seconds), **time to first token** (catches dead or severely overloaded queues), **inter-token idle timeout** (catches streams that freeze halfway through a sentence), and an **overall request deadline**. Pass the remaining budget down through every downstream call so a late retry never keeps burning money and worker slots long after the user has given up and closed the tab.

## Timeouts that cooperate

Four clocks protect a single call. A request consists of several calls, and they have to share the time.

Giving every microservice or pipeline step its own independent 30-second timeout creates zombie work: a request can keep chaining retries for two minutes after the browser gave up. Passing a single shared deadline down the call stack lets later stages adapt intelligently when an earlier stage runs slow. In the program a request has 6,000 ms for four steps. Once the search takes 150 ms, and once 2,600 ms. What should happen to the later steps in the second case?

```python run Pass on what is left
def call(budget_ms, steps):
    left = budget_ms
    for name, need, minimum in steps:
        if left < minimum:
            print(f"{name:9s} skipped, only {left} ms left"); continue
        used = min(need, left); left -= used
        print(f"{name:9s} used {used:4d} ms", "(cut off)" if used < need else "")
    return left
for retrieve in (150, 2600):
    print(f"\nretrieval takes {retrieve} ms")
    call(6000, [("rewrite", 400, 200), ("retrieve", retrieve, 100), ("rerank", 300, 3300), ("generate", 3000, 1500)])
```

Watch what happens when retrieval spikes to 2,600 ms: because the shared deadline only has 3,000 ms left, the optional `rerank` step skips itself automatically so the essential `generate` step still has enough room to produce an answer. Cooperative deadlines turn partial slowdowns into slightly simpler answers instead of total timeouts.

## Retries

The time is up, or there was an error. Should you try again?

Retries turn brief network blips and 503 hiccups into invisible successes, *provided* you only retry transient errors, respect `Retry-After` headers, cap total attempts, and add random jitter so thousands of clients do not slam a recovering API in synchronised waves. Build a disciplined retry policy here:

```exercise Decide whether to retry
Return the seconds to wait, or `None` to give up. Retry on 408, 429, 500, 502, 503, 504 and 529, for at most 4 attempts. `attempt` is 1 after the first failure. If `retry_after` is given, use it. Otherwise return a random value between 0 and `min(cap, base * 2 ** (attempt - 1))`.
=== starter
import random

def wait_for(status, attempt, retry_after=None, base=1.0, cap=20.0):
    return None

print([wait_for(503, a) for a in range(1, 5)])
=== check
Never retries a bad request :: wait_for(400, 1) is None
Respects the server :: wait_for(429, 1, retry_after=7) == 7
Gives up after 4 attempts :: wait_for(503, 4) is None
Stays within the growing limit :: all(0 <= wait_for(503, 3) <= 4 for _ in range(200))
Uses jitter :: len({wait_for(503, 3) for _ in range(20)}) > 5
=== hint
Return `None` first if the status is not in the set or `attempt >= 4`. Then handle `retry_after`. Then `random.uniform(0, ...)`.
=== solution
import random
RETRY = {408, 429, 500, 502, 503, 504, 529}

def wait_for(status, attempt, retry_after=None, base=1.0, cap=20.0):
    if status not in RETRY or attempt >= 4:
        return None
    if retry_after is not None:
        return retry_after
    return random.uniform(0, min(cap, base * 2 ** (attempt - 1)))

print([wait_for(503, a) for a in range(1, 5)])
```

One rule saves countless production meltdowns: retry in **one** layer only. Modern stacks often have automatic retries built into the model SDK, your application HTTP client, and your background job queue. If all three default to three attempts, one struggling upstream endpoint suddenly gets hit with 3 × 3 × 3 = 27 calls for a single user request, turning a small hiccup into a self-inflicted outage.

```note pitfall Stacked retries cause self-inflicted DDoS storms
Model SDKs often retry twice by default, your HTTP gateway retries three times, and your background job worker retries five times. When an upstream provider slows down for 20 seconds, a single user request explodes into 3 × 3 × 5 = 45 overlapping calls, blowing through your org's rate-limit quota and turning a brief blip into a total outage across every tenant. Disable automatic retries in inner layers and enforce a single retry budget at one boundary.
```

## Do it once

Repeating is harmless as long as the call only reads. What if it does something?

In distributed systems, a timeout means "unknown", not "failed". Your refund request or email-send call may have timed out before reaching the server, or it may have succeeded completely right before the network dropped the response. For any action with external side effects, generate an **idempotency key** before the first attempt and send that exact same key on every retry so the receiving service recognises repeats and returns the original outcome instead of executing twice.

```note contexttrace Idempotency across tools, gateways, and storage
This pattern shows up across three different layers as you move toward **Shipping**. In a **Support desk** agent, every refund or email action needs an idempotency key stored before calling the external API so a timeout retry never refunds a customer twice. In an **LLM gateway**, deduplicating retried requests prevents double-billing a tenant on a flaky network hop. And in file ingestion pipelines that write to both object storage (S3) and Postgres, which cannot share a transaction, avoid deleting an S3 object on rollback when content-hashed keys can collide under concurrent uploads; instead, let a nightly sweep remove orphaned objects with no matching database row.
```

## Exactly once does not exist

The key solves this for calls to others. The same problem exists inside your own system.

Networks drop packets, and processes crash right after sending a response. That leaves distributed systems with two honest delivery guarantees: **at most once** (messages can silently vanish) or **at least once** (messages may arrive twice). For important work, choose at-least-once delivery and make duplicate handling harmless in your own code:

- **Natural keys and unique constraints:** `INSERT … ON CONFLICT DO NOTHING` turns a repeated write into a safe no-op.
- **Transactional deduplication:** record each processed message or step ID in a table inside the *exact same database transaction* as the business change it produces.
- **The outbox pattern:** write your state change and the `"send this notification"` row in one local transaction, and let a background worker publish from that outbox. That closes the dangerous crash window between updating the database and firing an external event.

## Circuit breakers and fallbacks

Repeating helps against short disturbances. Against long ones, it makes everything worse.

When a provider is genuinely down, retrying every incoming request just makes every user wait through twenty seconds of timeouts before seeing an error, while hammering the provider as it tries to recover. A **circuit breaker** watches recent failure rates and temporarily stops sending traffic to a broken dependency, failing fast so your app can step cleanly down a degradation ladder:

```flow Degrade in steps
Main model -> Same model, other region -> Another model | tested on your evaluation set -> Simpler feature | search results without an answer -> Honest message
```

Every rung on that ladder needs regular testing. A fallback model you have never run through your evaluation suite is an incident waiting to happen: system prompt conventions, JSON schema strictness, and tool-calling formats differ across providers, and unused API keys expire. Route a tiny slice of live or synthetic traffic to your fallback every day so you discover broken wiring at 2 p.m. on a Tuesday rather than during a real outage.

```note production In-process retries vs gateways and durable execution
For request/response apps, a single resilience helper (`tenacity` in Python, `p-retry` or `cockatiel` in TypeScript) inside your model client handles jittered backoff and deadlines cleanly. Once multiple services share providers or agents execute multi-minute workflows, move failover and rate-limit pooling into a shared gateway (`LiteLLM`, `Portkey`, `Envoy`) and run agent loops on durable execution (`Temporal`, `Restate`, `Inngest`) so a worker crash resumes from the last completed tool call.
```

## Do the arithmetic of "always works"

You now have two tools: repeating, and falling back to something else. What does each of them bring?

Reliability math follows two simple rules that sharpen engineering priorities immediately. Components in **series** multiply their availability downwards: a request that depends on sign-in (99.99%), Postgres (99.95%), search (99.9%), and an LLM (99.5%) succeeds only 99.34% of the time, nearly five hours of failure every month. Independent fallbacks in **parallel** multiply their *failure* rates downwards: two truly independent providers at 99.5% can reach 99.9975%, *if* failover actually works and both do not break from the same shared cause. Run the numbers to see where reliability gains really come from:

```python run What retries and fallbacks buy
month_min = 30 * 24 * 60
def show(name, ok): print(f"{name:38s} {ok:.4%}  {month_min * (1 - ok):6.1f} bad minutes a month")
base = .9999 * .9995 * .999
one = .995
show("one model, no retry", base * one)
short, long_ = 0.7, 0.3               # share of failures that pass in seconds / that last
retry = 1 - (1 - one) * (long_ + short * (1 - one))
show("with retries", base * retry)
show("retries and a tested fallback", base * (1 - (1 - retry) * 0.05))
show("fallback that works half the time", base * (1 - (1 - retry) * 0.5))
```

Notice what each layer buys: retries soak up brief transient hiccups, and a tested fallback covers full provider outages. Once both are in place, your *own* database and search tier become the weakest link in the chain. Spending weeks on a third model provider after that point will barely change anything. Look at the last line too: a fallback that works only half the time brings much less, which is why you should test it.

## Limits protect you as well

Until now the others were the problem. Sometimes it is your own users, or your own program.

Reliability means surviving both upstream outages and spikes in your own traffic. Put hard ceilings on requests and tokens per user, plus daily spending caps per customer or workspace. Put every background worker behind a bounded queue and fail fast once the queue is full. Without tenant-level limits, one customer's buggy loop (or a runaway agent retrying a broken tool) will burn through your shared provider rate limit and take down every other user on the platform.

## Overload

Limits hold back a single user. What if there are simply too many of them?

When incoming traffic exceeds what your system can finish, unbounded queues create a vicious spiral: waiting times climb until *every* request times out, meaning your servers burn 100% capacity producing answers nobody is left to read. Under overload, deliberate refusal keeps the platform alive for everyone else:

- **Bound every queue** and reject excess traffic immediately with a clear `"try again in 20 seconds"` and a `Retry-After` header.
- **Shed load by priority**, dropping background batch jobs first, then free or low-priority tiers, preserving headroom for paying interactive users.
- **Expire stale queued work.** If a chat request has already waited 30 seconds in a queue before reaching a worker, the user has almost certainly closed the tab. Drop it instead of burning tokens on a ghost.
- **Isolate with bulkheads:** keep separate worker pools and connection limits per feature so a slow document-summarisation batch cannot starve interactive chat.

## Promise something, then spend it

You will never prevent every failure. So decide how many are acceptable.

Aiming for "100% uptime" sounds heroic and fails in practice: it either freezes every release or teaches the team to ignore alarms. Instead, define a concrete **service level objective (SLO)** over a rolling window, such as `"99.5% of answers begin streaming within 4 seconds over 28 days."` The remaining 0.5% is your **error budget**. While budget remains, ship new features and experiments confidently; when budget runs dry, pause feature work and invest in reliability until stability recovers. An agreed number ends the endless tug-of-war between product speed and engineering caution.

Wire your pager to how *fast* that budget is burning rather than to raw error counts. `"At the current failure rate, the entire 28-day error budget will be exhausted in two hours"` deserves waking someone up immediately. `"Three timeouts happened in the last minute"` is background noise that causes alert fatigue.

## Rehearse

Everything in this chapter only works if somebody has tried it.

A reliability plan that only exists in a design doc usually fails on its first real outage. Once a month in staging, run a calm thirty-minute chaos drill: blackhole your primary model provider's hostname, inject three seconds of latency into search, force 429 rate-limit errors on one call in three, and kill a worker process halfway through an agent run.

Watch closely what a real user sees in the browser during each fault. Almost every team that runs this drill for the first time uncovers an embarrassing surprise: a retry loop that never actually triggers, a circuit breaker that never closes again, or a fallback model configured with a revoked API key. Finding those at noon in staging is infinitely better than finding them during a peak-hour incident.

## What to remember

- Set limits for connecting, for the first token, for pauses and for the whole request. Pass on the time that is left.
- Repeat only passing errors, with a growing and random wait, and in one layer only.
- A timeout means "unknown". Give every action a key, so that a repetition does no harm.
- Plan the steps down: another region, another model, a simpler feature, an honest message.
- Test the fallback every day, and practise a failure every month.

Now your system survives bad days. But would you notice if it was *wrong* and not down? [The next chapter](#/c/observability) makes this visible. To build these mechanisms, take [the LLM gateway](#/b/llm-gateway).

```quiz
Q: A payment tool times out. What is safe?
- Retry at once
+ Retry with the same idempotency key
- Assume it failed and tell the user
> The payment may have gone through. The same key lets the service return the first result rather than charge twice.

Q: Why add jitter to backoff?
+ So clients do not all retry at the same moment
- To reduce tokens
- To make waits shorter
> Synchronised retries hit a recovering server in waves.

Q: A request passes four services, each up 99.9% of the time. What is the most it can achieve?
- 99.9%
+ About 99.6%
- 99.99%
> In a row, availability multiplies: 0.999 to the power of four.

Q: Traffic doubles during an outage of one provider and the queue grows to 90 seconds. What is best?
- Let everyone wait
+ Refuse new low-priority requests at once and drop those too old to matter
- Restart all servers
> Working on requests that people have abandoned helps nobody. Shedding load keeps the rest healthy.
```
