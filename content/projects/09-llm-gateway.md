---
title: Model gateway
level: Advanced
time: about 2 weeks
summary: The single door to every model: keys, budgets, routing, fallback, caching and logs.
needs: cost-and-latency, reliability, observability, architecture
book: 10:456-472
terms: gateway router cache fallback rate limiting monitoring
---
You have five AI projects by now. Each has its own copy of the API key, its own way to try again, and its own idea of what a token costs. On Sunday a loop in one of them runs all night. On Monday you see a large bill, and you cannot say which project it was.

When you have finished, you can:

- send all model calls through one service, with a key for each app
- stop an app at its limit without disturbing the others
- keep answering when a provider is down
- change the model behind every app with one setting

Build [An LLM gateway](#/b/llm-gateway) in the app first. It has the same parts with pretend providers. Here real requests pass through, as streams, and real money is counted. The theory is in [cost and latency](#/c/cost-and-latency), [reliability](#/c/reliability), [observability](#/c/observability) and [architecture](#/c/architecture).

## What you are building

You are building a proxy, a service that stands between your projects and the providers. Every project calls it instead of calling a provider. Platform teams in larger companies run exactly this, and it is a classic question in system design interviews.

```flow
App | own key -> Authenticate -> Budget and limits -> Cache -> Route -> Provider | retry, break, fall back -> Record usage -> App
```

The apps notice almost nothing. They send the same requests to a different address. In return, every rule about keys, money and failures now has one place.

## Follow one request

A gateway has to do a lot in a very short time, and the order matters. This table follows one request from top to bottom.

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

The row "First token" divides the whole story. Before it, the gateway may still try another provider, and nobody will know. After it, the person has already read the beginning of an answer, and no other model can continue it sensibly.

One trap is hidden in the last rows. A stream can fail *after* the provider has reported success with status 200. So watch for error events inside the stream, and for a connection that ends without the final event. If you count only status codes, you will see a healthy system in the middle of an outage.

## Every part, and why it exists

These parts do the work of that table. An **alias** is a name of your own, such as `best`, that stands for a model. A **breaker** stops calls to a provider that keeps failing. You will build both in stages 4 and 5.

| Part | Holds or does | Rule |
|---|---|---|
| App key | Hash, app, team, allowed aliases, monthly limit | Show it once. Store only the hash |
| Alias table | `best` → provider, model, settings, version | Changes are recorded: who, when, why |
| Limiter | Requests and tokens per key | In Redis, one atomic step, so many servers agree |
| Budget | Reserved and settled money per app | Reserve before the call, settle after |
| Breaker | Per provider *and* model: closed, open, trying | One slow model must not close a healthy one |
| Adapter | Your format ↔ the provider's | The only place that knows a provider's quirks |
| Usage record | App, alias, real model, tokens, cached tokens, cost, time to first token, total time, status, retries | Ids and numbers. Prompts live elsewhere with stricter access |

## How the stages connect

First the gateway must do no harm. Then it learns one duty after another.

1. **Pass-through.** Requests go through, as quickly as before.
2. **Keys and usage.** You know who spent what.
3. **Limits.** Nobody can spend everything.
4. **Staying up.** A provider may fail, and the apps continue.
5. **Routing and caching.** Models change without a release, and repeated questions are free.
6. **Load.** You know where its limit is.

Everything depends on this service from now on. So after each stage, move one small project onto it and let it run for a few days.

## Stage 1: Pass-through with streaming

A gateway that makes every app slower will be avoided. So the first version does almost nothing, and does it fast.

1. Accept a request, forward it to one provider, and send the reply back.
2. Pass on each piece of the stream as it arrives. If you collect the answer first, the person stares at an empty page.
3. If the app closes the connection, cancel the call to the provider. Otherwise it goes on writing, and you go on paying, for nobody.
4. Measure the time with and without the gateway.

**Finished when** the added delay is under 20 ms, and closing the browser stops the spending.

## Stage 2: Keys and usage

Requests go through, and you still cannot answer the question from Monday: which app was it?

1. Give each app a key of your own making. Show it once, and store only its hash. Then a stolen database contains no usable keys.
2. Keep the real provider keys in the gateway alone.
3. For each call, record the app, the tokens, the cost, the time, the model, the status and the version of the prompt.
4. Write this record *after* the response, so that nobody waits for it. Write it for cancelled calls too, because they also cost money.

Then compare your total with the provider's bill. If they differ, something is not being counted.

**Finished when** one SQL query gives yesterday's cost by app and model, and matches the provider's bill within 2%.

## Stage 3: Limits

Now you would know on Monday who it was. It would be better if it had stopped on Sunday. So each app gets a limit.

The usual way is a token bucket. Picture a bucket that is filled at a steady rate, up to its edge. Each request takes some out. If there is not enough in it, the request is refused. So an app may have a short burst, but no permanent flood. Write it:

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

Note the third check: a refused request takes nothing. Otherwise an impatient app that keeps asking would never be served again.

Two things are still missing for real use:

1. You do not know in advance how long an answer will be. Reserve an estimate before the call, and correct it afterwards.
2. If you run several gateway servers, each would have its own bucket, and the limit would multiply. Keep the bucket in Redis, and change it in one atomic step.

**Finished when** a runaway script reaches its own limit and other apps notice nothing.

## A breaker you can watch

Money is under control. The next danger is a provider that stops answering. Trying again helps if the problem lasts a second. But if it lasts ten minutes, every single request first waits for a time-out and then goes to the backup.

A breaker remembers. After three failures in a row it stops asking, and sends everything to the backup at once. After a pause it lets a request through as a test. In this program the main provider is down from second 2 to second 10, and the breaker rests for 5 seconds. In how many of those nine seconds does somebody have to wait for a failure?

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

In four: seconds 2, 3 and 4, until the breaker opens, and second 9, when it tests again. In the other five the backup answers at once. Look also at seconds 11 to 13. The provider is healthy again, but nobody has asked it yet. That is the price of the pause.

In a real gateway many requests arrive in the same second. Let only *one* of them be the test, while the others keep using the backup.

## Stage 4: Stay up

Now combine the three ways to deal with a failure. Each fits a different length.

1. **Try again** for failures of a moment. Wait a little longer each time, with a random part, so that not all apps come back in the same instant.
2. **The breaker** for failures of minutes. Keep one for each provider *and* model, since one slow model says nothing about the others.
3. **The backup list** for each route, so that there is somewhere to go.
4. Never change the provider after the first token has reached the app. End the stream with a clear error instead.

Test every backup model with your own cases as well. A prompt that was written for one model may give odd results on another.

**Finished when** you block one provider in your test environment and users get answers, slightly slower.

## Stage 5: Route and cache

The gateway now protects. It can also make life easier, because it alone knows which model is really used.

1. Let apps ask for an alias such as `fast` or `best`. A table in the gateway says which model that is today.
2. Record every change to this table: who, when and why. It changes the behaviour of all apps at once.
3. Allow a share, for example 10% of the requests to a new model.
4. Add an exact cache: the same request gets the stored answer. The key must contain everything the answer depends on, also the rights of the user. [Cost and latency](#/c/cost-and-latency) shows how to build such a key.

**Finished when** you move 10% of traffic to a new model with a configuration change, and compare the two in your [evaluation tool](#/p/eval-platform).

## Stage 6: Load

Everything goes through one door. So you must know how many people fit through it, before they come. Model calls are unusual here: the server does little work, but it holds each connection open for many seconds.

1. Write a fake provider that sends a slow stream. Real calls would be expensive, and would test the provider instead of you.
2. Open a hundred streams, then several hundred, and watch memory, open connections and the added delay.
3. Let the fake provider fail in the middle of some streams, and check that the records are still right.
4. Find out what gives up first. It is often the pool of connections, or one slow function that blocks all the others.

**Finished when** you know how many streams one server holds, and what fails first.

## Decisions you will have to defend

The first question will be why you did not simply install a finished product. It is a fair question, and the honest answer depends on whether you are learning or running a company.

| Question | Start with | Change when |
|---|---|---|
| Build, or use an open-source proxy? | Build once to learn. At work, usually use one | You need rules that it cannot express |
| One common format for all providers? | Yes for the basics, with a way to pass special options through | Hiding differences completely removes the best features |
| Redis is down: allow or refuse? | Allow, with a small limit in memory, and alert | The budget is a hard legal or financial limit |
| Cache by meaning? | No | Answers are public, stable, and wrong hits are measured |

## When the numbers move, look here first

Since everything passes through the gateway, it is the first to be blamed. Sometimes that is right. These three patterns tell you where to look.

- **Your cost is lower than the bill.** Look for cancelled streams, retries, and thinking or cache tokens you do not count.
- **Slow for everyone, provider healthy.** Your own event loop is blocked, or the connection pool is full.
- **One app gets many 429s, but uses little.** The bucket counts reserved tokens, and that app sets a huge output limit.

## What breaks in production

You have moved the risks of all your projects to one place. That makes them easier to control, and it makes the first row of this table much worse than before.

| Failure | Why | Defence |
|---|---|---|
| The gateway goes down, so everything does | Single point of failure | Several copies, no local state |
| Usage missing for some calls | Client left early | Record on cancellation too |
| The fallback gives odd answers | Prompt tuned for another model | Evaluate each fallback |
| Logs leak personal data | Full prompts stored | Redact, restrict, expire |

## Dropped into a system like this at work

Ask the team that runs the gateway:

- What happens when it is down?
- Are budgets enforced before the money is spent, or after?
- When was the backup last used?
- Who can read stored prompts?

If the backup has never been used, then nobody knows whether it works. Suggest a planned test on a quiet morning.

## What to remember

- One door for all model calls gives every rule one place.
- Reserve before the call, and settle after it. Count cancelled calls too.
- Try again for seconds, use a breaker for minutes, and have a backup for both.
- After the first token, no more change of provider.
- The gateway itself must not be the single thing whose failure stops everything.

Here a delay of 20 ms was your limit. In the next brief, every tenth of a second can be heard: [Realtime voice agent](#/p/voice-agent).

```quiz
Q: The provider fails after 200 tokens have been shown to the user. What should happen?
- Silently continue with another model
+ Tell the client the stream broke, and let it retry the whole answer
- Restart without telling anyone
> Joining half an answer to another model's continuation gives nonsense. Fallback is only safe before the first token.
```
