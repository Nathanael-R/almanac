---
title: Reliability
part: Production
minutes: 19
summary: Timeouts, retries, fallbacks and idempotency. Your provider will have a bad day. Plan it now.
book: 10:456-460
terms: gateway fallback reliability rate limit retry
---
## Assume failure

If each call succeeds 99.5% of the time, an agent that makes 20 calls hits a failure in about one task in ten. Handling that is a normal part of the feature.

```lab backoff
```

## Timeouts

Set several: connecting (a few seconds), time to first token, gap between tokens, and the whole operation. Pass the remaining time down, so a retry never outlives the user's patience.

## Retries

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

Retry in **one** layer. If the SDK, your service and the queue each try three times, one failure becomes 27 calls.

## Circuit breakers and fallbacks

After several failures in a row, stop calling for a while. This **circuit breaker** saves your users the wait and gives the provider room to recover. Meanwhile, step down:

```flow Degrade in steps
Main model -> Same model, other region -> Another model | tested on your evaluation set -> Simpler feature | search results without an answer -> Honest message
```

A fallback you have never evaluated is an incident waiting to happen. Prompts, schemas and tool formats often differ between providers. Send it a little traffic every day.

## Do it once

A timeout means "unknown", not "failed". For anything with side effects, create an idempotency key before the first attempt and send the same one on each retry.

```note contexttrace You already handle a hard case
`upload_document` writes to S3 and Postgres, which cannot share a transaction, and it removes the S3 object if the commit fails. Good. Two gaps remain. If the process dies between upload and commit, the file is orphaned, so run a nightly job that deletes objects with no matching row. There is also a narrow race. The key is the content hash, so two uploads of the same file share one object. Request A fails at commit and rolls back. Request B, which was waiting on the unique constraint, now proceeds and uploads. Then A's clean-up deletes the object B just wrote. Remove files only in the nightly job and that race disappears.
```

## Limits protect you as well

Limit requests and tokens per user, and money per customer per day. Queue with a maximum length and reject the rest quickly. One customer's faulty script should not use up everyone's rate limit.

## Do the arithmetic of "always works"

Things in a row multiply: a request that needs sign-in (99.99%), database (99.95%), search (99.9%) and a model (99.5%) works 99.34% of the time. That is almost five hours of failure in a month. Things side by side help: two independent providers at 99.5% give 99.9975%, *if* switching works and they do not fail for the same reason.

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

Retries cure hiccups, fallbacks cure outages. After both, your *own* database and search are the weakest part. Improving the model side further would be wasted effort.

## Promise something, then spend it

A **service level objective** is a target over time: "99.5% of answers start within 4 seconds, over 28 days." The other 0.5% is your **error budget**. While some is left, ship new things. When it is used up, work on stability until it recovers. This ends the eternal argument between speed and safety, because a number decides.

Alert on how *quickly* the budget burns, not on each error: "at this speed the month's budget is gone in two days" wakes someone. "Three errors in the last minute" does not.

## Timeouts that cooperate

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

One deadline for the whole request, handed down. On a slow day the optional step (rerank) is dropped to protect the essential one (generate). If every service has its own fixed 30 seconds, a request can live for two minutes after the user has gone.

## Overload

When more arrives than you can do, waiting lines grow without end and *everybody* fails. Better to refuse some:

- Limit the queue's length, and refuse at once with "try again in 20 seconds".
- Refuse the least important first: background jobs, then free users, then the rest.
- Drop what nobody waits for any more. If a request sat 30 seconds in the queue, the person has probably left.
- **Bulkheads:** separate pools for separate features, so that a stuck summary function cannot use up every connection.

## Exactly once does not exist

Networks give you "at most once" (may be lost) or "at least once" (may repeat). Choose at least once, and make repeats harmless:

- natural keys: `INSERT … ON CONFLICT DO NOTHING`
- a table of processed message ids, written in the *same transaction* as the effect
- the **outbox**: write the change and "send this message" in one transaction, and let a worker send it. This removes the gap between "saved" and "announced".

## Rehearse

Once a month in a test environment: block the provider's address, add 3 seconds to every search, return 429 for one call in three, kill a worker halfway. Watch what users would see. Every team that does this for the first time finds a retry that was never executed and a fallback with an expired key.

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
