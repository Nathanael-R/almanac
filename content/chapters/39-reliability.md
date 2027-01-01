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

You could simply say, "After 60 seconds, we give up." But that doesn't suit a model. If nobody answers at all, you want to know after three seconds. And if a long answer is running nicely, it may take 45 seconds, and nothing is wrong.

So use four clocks:

- **Connecting**: a few seconds.
- **Until the first word**: if it takes too long, the other side is overloaded.
- **Between two words**: notices if the answer gets stuck in the middle.
- **For everything together**: at some point, the user has gone.

Tell each step how much time is left. Otherwise, something goes on working and costing money, although nobody is waiting for it any more.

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

Look at what happens when the search suddenly takes 2,600 ms. Only 3,000 ms are left. So the program leaves out `rerank`, which is nice but not necessary. Then there is enough time for `generate`. The user gets a slightly simpler answer, and not an error.

## Retries

The time is up, or there was an error. Should you try again?

Many errors are gone a second later. If you try again, nobody notices them. But there are rules for it. Only try again if it can help. Wait as long as the other side asks you to (`Retry-After`). Don't try for ever. And wait for a slightly random time, so that not everybody comes back at the same moment. Write that yourself:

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

One rule prevents many disasters: try again in **one** place only. The library for the model often does it by itself. So does the one for the network, and so does your queue. If each of them tries three times, one request turns into 3 × 3 × 3 = 27. And all that while the other side is having trouble anyway.

```note pitfall 3 × 3 × 5 = 45
The library tries 3 times. Around it, your gateway tries 3 times. And the worker tries 5 times. That makes up to 45 requests for a single one. If the provider is slow for 20 seconds, you make it much worse.

Decide on **one** place that tries again. Switch it off everywhere else.
```

## Do it once

Repeating is harmless as long as the call only reads. What if it does something?

If no answer comes, you don't know that it failed. You know **nothing**. Perhaps the money was paid back, and only the answer got lost.

So give each such action a label of its own **before** the first try, called an **idempotency key**. Send the same label along each time. Then the other side knows, "I have already done this one," and doesn't do it twice.

```note contexttrace Doing something twice without harm
If a request is repeated, nothing should happen twice. You need that in many places. In **Support desk**, nobody should get their money back twice. In **LLM gateway**, no request should be charged twice. So each action gets its own label, which you save **before** you do it.

Files are a special case. If something goes wrong while saving, don't delete the file at once, because somebody else may need the same one. Let a program look for leftover files at night instead.
```

## Exactly once does not exist

The key solves this for calls to others. The same problem exists inside your own system.

On a network, messages get lost. And a program can crash just after it has sent an answer. So you can only choose between two things. **At most once** means that a message may get lost. **At least once** means that it may arrive twice. For important work, take the second, and make sure that getting it twice does no harm:

- **Natural keys and unique constraints:** `INSERT … ON CONFLICT DO NOTHING` turns a repeated write into a safe no-op.
- **Write it down together.** Save the number of the job in the same step as the change itself. Then either both are there, or neither.
- **The outbox pattern:** write your state change and the `"send this notification"` row in one local transaction, and let a background worker publish from that outbox. That closes the dangerous crash window between updating the database and firing an external event.

## Circuit breakers and fallbacks

Repeating helps against short disturbances. Against long ones, it makes everything worse.

If a provider is really down, it makes no sense to keep everybody waiting for twenty seconds each time. A **circuit breaker** works like a fuse at home. If there are too many errors, it switches off for a while. Then your app knows at once, and can offer something simpler:

```flow Degrade in steps
Main model -> Same model, other region -> Another model | tested on your evaluation set -> Simpler feature | search results without an answer -> Honest message
```

Try out each of these steps regularly. A spare model that you have never tested is no help. It may need a different prompt, or the key may have run out. So send a few requests there every day. Then you find the problem on a quiet afternoon, and not when you need it.

```note production Start small here too
For an ordinary app, one small function that tries again sensibly is enough. In Python, there is `tenacity` for it.

If several programs use the same provider, put that in one shared place. And if an agent works for many minutes, use a tool that remembers how far it got. Then it can carry on after a crash.
```

## Do the arithmetic of "always works"

You now have two tools: repeating, and falling back to something else. What does each of them bring?

There are two simple rules for how often something works.

**One after the other:** if you need the login (99.99%), the database (99.95%), the search (99.9%) **and** the model (99.5%), it all works only 99.34% of the time. That makes nearly five hours without service a month.

**One instead of the other:** if you have two providers with 99.5% each, and one is enough, you get up to 99.9975%. But only if switching over really works, and both don't fail for the same reason. Work it out:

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

Trouble can also come from your own users. Set a limit on how much each may ask for, and on how much each customer may spend in a day. Give each queue a maximum length. Otherwise, one customer with a faulty program uses up everything, and nobody else gets an answer.

## Overload

Limits hold back a single user. What if there are simply too many of them?

If more comes in than you can do, and everybody is let into the queue, something strange happens. In the end, **nobody** gets an answer in time. Your server works flat out on answers that nobody is waiting for any more. So it is better to send some people away at once:

- **Give each queue a maximum length.** If it is full, say at once, `"Please try again in 20 seconds"`.
- **Leave out the unimportant things first.** Jobs in the background can wait. Then come free users. So there is room for those who are paying and waiting right now.
- **Expire stale queued work.** If a chat request has already waited 30 seconds in a queue before reaching a worker, the user has almost certainly closed the tab. Drop it instead of burning tokens on a ghost.
- **Keep things apart.** Each feature has its own workers. So a big job can't block the chat.

## Promise something, then spend it

You will never prevent every failure. So decide how many are acceptable.

"It must never fail" sounds good, but it is impossible. Instead, agree on a number, such as `"99.5% of answers begin within 4 seconds"`, over 28 days. This is called an **SLO**.

So 0.5% may go wrong. That is your **error budget**. As long as some of it is left, you can try out new things. If it is used up, you repair first. So nobody has to argue any more about whether to be quick or careful.

Wire your pager to how *fast* that budget is burning rather than to raw error counts. `"At the current failure rate, the entire 28-day error budget will be exhausted in two hours"` deserves waking someone up immediately. `"Three timeouts happened in the last minute"` is background noise that causes alert fatigue.

## Rehearse

Everything in this chapter only works if somebody has tried it.

A plan that has never been tried out usually doesn't work. So once a month, have a fire drill, in a test environment. Cut the connection to the model. Make the search three seconds slower. Let every third request fail. Stop a worker in the middle of its job.

Watch what a user sees while that happens. Nearly everybody is surprised the first time. Something never tries again. The fuse never switches back on. Or the key for the spare model ran out long ago. It is much better to find that at midday in a test than at night when it really matters.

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
