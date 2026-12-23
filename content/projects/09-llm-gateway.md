---
title: Model gateway
level: Advanced
time: about 2 weeks
summary: The single door to every model: keys, budgets, routing, fallback, caching and logs.
needs: cost-and-latency, reliability, observability, architecture
book: 10:456-472
terms: gateway router cache fallback rate limiting monitoring
---
## What you are building

A proxy that all of your projects call instead of calling providers directly. Platform teams run exactly this, and it is a classic interview system.

```flow
App | own key -> Authenticate -> Budget and limits -> Cache -> Route -> Provider | retry, break, fall back -> Record usage -> App
```

## Stage 1: Pass-through with streaming

Forward requests to one provider and stream the reply without collecting it first. If the client disconnects, cancel the upstream call.

**Finished when** the added delay is under 20 ms, and closing the browser stops the spending.

## Stage 2: Keys and usage

Issue your own keys per app, and store only their hashes. Record tokens, cost, latency, model, status and prompt version for each call. Write the record after the response, so nobody waits for it.

**Finished when** one SQL query gives yesterday's cost by app and model, and matches the provider's bill within 2%.

## Stage 3: Limits

```exercise A token bucket
Complete `take(n, now)`. The bucket refills at `rate` per second up to `capacity`. If at least `n` are available, remove them and return `True`. Otherwise change nothing except the refill and return `False`.
=== starter
class Bucket:
    def __init__(self, capacity, rate, now=0.0):
        self.capacity, self.rate = capacity, rate
        self.tokens, self.at = capacity, now

    def take(self, n, now):
        return True

b = Bucket(capacity=10, rate=2)
print([b.take(6, 0), b.take(6, 0), b.take(6, 1)])
=== check
Empties and refills :: (lambda b: [b.take(6, 0), b.take(6, 0), b.take(6, 1)])(Bucket(10, 2)) == [True, False, True]
Never exceeds capacity :: (lambda b: [b.take(10, 0), b.take(11, 1000), b.take(10, 1000)])(Bucket(10, 2)) == [True, False, True]
A refused call costs nothing :: (lambda b: [b.take(8, 0), b.take(5, 0), b.take(2, 0)])(Bucket(10, 2)) == [True, False, True]
=== hint
First `self.tokens = min(self.capacity, self.tokens + (now - self.at) * self.rate)` and `self.at = now`. Then compare with `n`.
=== solution
class Bucket:
    def __init__(self, capacity, rate, now=0.0):
        self.capacity, self.rate = capacity, rate
        self.tokens, self.at = capacity, now

    def take(self, n, now):
        self.tokens = min(self.capacity, self.tokens + (now - self.at) * self.rate)
        self.at = now
        if self.tokens < n:
            return False
        self.tokens -= n
        return True

b = Bucket(capacity=10, rate=2)
print([b.take(6, 0), b.take(6, 0), b.take(6, 1)])
```

You do not know the output length in advance. Reserve an estimate, then correct it afterwards. With several gateway servers, keep the bucket in Redis and update it atomically.

**Finished when** a runaway script reaches its own limit and other apps notice nothing.

## Stage 4: Stay up

Retries with jitter, a circuit breaker per provider and model, and a fallback list per route. Never switch provider once you have streamed the first token to the client.

**Finished when** you block one provider in your test environment and users get answers, slightly slower.

## Stage 5: Route and cache

Apps ask for an alias such as `fast` or `best`. The gateway maps it to a model, so changing models needs no deployment. Add an exact cache with the safe key from chapter 37.

**Finished when** you move 10% of traffic to a new model with a configuration change, and compare it in project 4.

## Stage 6: Load

Test with a fake provider: hundreds of open streams, slow replies, errors half-way.

**Finished when** you know how many streams one server holds, and what fails first.

## Every part, and why it exists

| Part | Holds or does | Rule |
|---|---|---|
| App key | Hash, app, team, allowed aliases, monthly limit | Show it once. Store only the hash |
| Alias table | `best` → provider, model, settings, version | Changes are recorded: who, when, why |
| Limiter | Requests and tokens per key | In Redis, one atomic step, so many servers agree |
| Budget | Reserved and settled money per app | Reserve before the call, settle after |
| Breaker | Per provider *and* model: closed, open, trying | One slow model must not close a healthy one |
| Adapter | Your format ↔ the provider's | The only place that knows a provider's quirks |
| Usage record | App, alias, real model, tokens, cached tokens, cost, time to first token, total time, status, retries | Ids and numbers. Prompts live elsewhere with stricter access |

## Follow one request

| Moment | What happens |
|---|---|
| Arrives | Read the key, hash it, look it up (kept in memory for a minute) |
| + a little | Is the alias allowed? Take from the bucket. Reserve the estimated cost |
| | Exact cache? On a hit, answer now and record a cost of zero |
| | Choose the provider: alias, then breaker state |
| Sent upstream | Time limit for the *first token*, and another between tokens |
| First token | Send headers and text on. From here, no more fallback |
| Streaming | Pass on each piece without waiting. Count as you go |
| End, or client gone | Settle the real cost, update the breaker, write the record |

A provider's stream can fail *after* status 200. Watch for error events inside it, and for a connection that ends without the final event. Counting only status codes will show you a healthy system during an outage.

## A breaker you can watch

```python run Closed, open, trying again
class Breaker:
    def __init__(self, limit=3, rest=5):
        self.limit, self.rest = limit, rest
        self.failures, self.opened_at = 0, None

    def allows(self, now):
        return self.opened_at is None or now - self.opened_at >= self.rest

    def record(self, ok, now):
        if ok:
            self.failures, self.opened_at = 0, None
        else:
            self.failures += 1
            if self.failures >= self.limit:
                self.opened_at = now

breaker, calls_to_main = Breaker(), 0
for second in range(16):
    down = 2 <= second < 11
    if breaker.allows(second):
        calls_to_main += 1
        breaker.record(ok=not down, now=second)
        used = "main failed, used backup" if down else "main"
    else:
        used = "backup at once"
    print(f"{second:2d}s {used}")
print(calls_to_main, "calls reached the main provider")
```

Without the breaker, everyone waits for a time-out before getting the backup. With it, only a few requests pay that price. In a real gateway, let just one request try again while the others keep using the backup.

## Decisions you will have to defend

| Question | Start with | Change when |
|---|---|---|
| Build, or use an open-source proxy? | Build once to learn. At work, usually use one | You need rules that it cannot express |
| One common format for all providers? | Yes for the basics, with a way to pass special options through | Hiding differences completely removes the best features |
| Redis is down: allow or refuse? | Allow, with a small limit in memory, and alert | The budget is a hard legal or financial limit |
| Cache by meaning? | No | Answers are public, stable, and wrong hits are measured |

## When the numbers move, look here first

- **Your cost is lower than the bill.** Look for cancelled streams, retries, and thinking or cache tokens you do not count.
- **Slow for everyone, provider healthy.** Your own event loop is blocked, or the connection pool is full.
- **One app gets many 429s, but uses little.** The bucket counts reserved tokens, and that app sets a huge output limit.

## What breaks in production

| Failure | Why | Defence |
|---|---|---|
| The gateway goes down, so everything does | Single point of failure | Several copies, no local state |
| Usage missing for some calls | Client left early | Record on cancellation too |
| The fallback gives odd answers | Prompt tuned for another model | Evaluate each fallback |
| Logs leak personal data | Full prompts stored | Redact, restrict, expire |

## Dropped into a system like this at work

Ask: what happens when it is down? How are budgets enforced, before or after spending? When was the fallback last used? Who can read stored prompts?

```quiz
Q: The provider fails after 200 tokens have been shown to the user. What should happen?
- Silently continue with another model
+ Tell the client the stream broke, and let it retry the whole answer
- Restart without telling anyone
> Joining half an answer to another model's continuation gives nonsense. Fallback is only safe before the first token.
```
