---
title: Retry, politely, and know when to stop
stage: Index it by itself
file: retries.py
node: worker
gives: Short outages heal themselves, hopeless jobs stop
prod: Most SDKs have a `max_retries` setting. Find out whether the gateway, the SDK and your own code are all retrying, because three times three times three is 27 calls.
deep: reliability#Retries | model-apis#Errors | reliability#Timeouts
repo: chunking.py
probe: status = "failed" :: Any error marks the document `failed` for good, even a two-second network hiccup.
---
The embedding service replies: `429 Too Many Requests`. Wait for a moment, and it will work. Or it replies: `400 Bad Request`, the text is too long. That will still be so tomorrow. Trying again only makes sense in the first case, which is called a [[transient-error]].

The [[status-code]] tells you which case it is:

| Code | Meaning | Try again? |
|---|---|---|
| 429 | too many requests | yes, a little later |
| 500, 502, 503, 504 | the other side has a problem | yes |
| 408 | took too long | yes |
| 400, 401, 413, 422 | something is wrong with your request | no, a person has to change something |

## How long to wait?

If you wait one second every time, you keep knocking at the door of a service that is just trying to get up. So double the waiting time after each try, up to a limit. This is called exponential [[backoff]]:

```python
base, cap = 1, 60
print([min(cap, base * 2 ** (attempt - 1)) for attempt in range(1, 9)])
```

```output
[1, 2, 4, 8, 16, 32, 60, 60]
```

There is one more problem. If a service fails, it fails for everybody at the same moment. If all of them wait exactly the same time, they all come back at the same moment too. Compare the three ways:

```play A hundred clients come back
select plan = same wait, doubling, doubling + jitter :: How they wait
===
import random, view
random.seed(4)
slots = [0] * 24
for _ in range(100):
    t = 0
    for n in range(3):
        cap = 2 if plan == "same wait" else 2 * 2 ** n
        t += random.uniform(0, cap) if "jitter" in plan else cap
        slots[min(23, int(t))] += 1
view.bars([(f"{i} s", v, str(v), "bad" if v > 50 else "") for i, v in enumerate(slots) if i < 16], "Requests arriving at the recovering service", top=100)
view.say({"same wait": "All hundred return together, again and again. The service falls over each time it gets up. This is a [[retry-storm|retry storm]].", "doubling": "Fewer waves, but each wave is still everybody at once.", "doubling + jitter": "Randomness spreads them out. The service gets room to recover."}[plan], "good" if "jitter" in plan else "bad")
```

The cure is chance. Each one waits a random time between 0 and the calculated value. This is called **jitter**.

If the server says itself how long to wait (`Retry-After`), wait at least that long.

## Stop at some point

After five attempts, it is over. The job is marked as `dead`, and a person can look at it. It must not simply disappear, since a customer's document depends on it.

```python
print(max(0.4, 20), max(3.0, None or 0))
```

```output
20 3.0
```

This is a small trick for the solution: `None or 0` gives 0 if the server has said nothing.

```predict
Q: Your code tries three times. It uses a library that also tries three times. And a gateway in between does the same. How often is a failing service called?
- 9 times >> You add where you should multiply.
+ 27 times >> 3 × 3 × 3. A service that is already struggling gets 27 times the load. Only one place should repeat.
- 3 times >> Only if the other two were switched off.
```

```build
=== task
`next_step(...)` should return `("dead", None)` or `("retry", seconds)`:

1. Dead, if the status is not in `TRANSIENT`, or if `attempt` has reached `most`.
2. Otherwise the waiting time is `min(cap, base * 2 ** (attempt - 1))`, multiplied by `rand()`.
3. It must not be shorter than `retry_after`, if there is one.
=== starter
import random

TRANSIENT = {408, 429, 500, 502, 503, 504}

def next_step(status: int, attempt: int, retry_after: float | None = None, most: int = 5,
              base: float = 1, cap: float = 60, rand=random.random) -> tuple[str, float | None]:
    """attempt is 1 after the first failure."""
    if attempt >= most:
        return "failed", None
    return "retry", base
=== lines
TRANSIENT = :: The status code tells you what to do. **429** too fast, **5xx** their fault, **408/504** too slow: try again. **400** your request is wrong, **401** your key is wrong, **413** too large: a person has to change something.
attempt >= most :: Five tries, then stop. The job moves to a **dead-letter queue**: a place where a person can look at it, fix the cause and send it again. "Failed" without such a place means "lost".
return "retry", base :: Waiting 1 s every time keeps a struggling service down. Doubling is **exponential backoff**, the random part is **jitter**. You nearly always want both.
rand=random.random :: Passing the randomness in lets a test choose it. Code that hides `random` or the clock inside can only be tested by hoping.
=== check
A bad request is not retried :: next_step(400, 1) == ("dead", None)
Gives up after the last attempt :: next_step(503, 5) == ("dead", None)
Waits double :: [next_step(503, n, rand=lambda: 1.0)[1] for n in (1, 2, 3)] == [1, 2, 4] :: `base * 2 ** (attempt - 1)`
Never above the cap :: next_step(503, 4, cap=5, rand=lambda: 1.0)[1] == 5
Uses jitter :: next_step(503, 3, rand=lambda: 0.5)[1] == 2 :: Multiply the full wait by `rand()`.
Respects Retry-After :: next_step(429, 1, retry_after=20, rand=lambda: 0.5)[1] >= 20 :: `max(wait, retry_after or 0)`
=== hint
First the two reasons to give up. Then `wait = min(cap, base * 2 ** (attempt - 1)) * rand()`, and `max` with `retry_after`.
=== solution
import random

TRANSIENT = {408, 429, 500, 502, 503, 504}

def next_step(status: int, attempt: int, retry_after: float | None = None, most: int = 5,
              base: float = 1, cap: float = 60, rand=random.random) -> tuple[str, float | None]:
    """attempt is 1 after the first failure."""
    if status not in TRANSIENT or attempt >= most:
        return "dead", None
    wait = min(cap, base * 2 ** (attempt - 1)) * rand()
    return "retry", max(wait, retry_after or 0)
```

## What you have now

A polite client: patient with short faults, and quick to give up on hopeless ones. The function gets its random numbers from outside, so a test can check it exactly. This is a good habit for time and chance.

The worker can now deal with errors. One danger remains: what do users see while a document is being replaced?

```work Ines, on call
"There are 340 messages in the [[dead-letter-queue|DLQ]]. Just replay them?"
- "Yes, now." >> If the cause is still there, you get 340 failures and the same queue again.
+ "First group them by error. Replay the ones whose cause is fixed." >> One look often shows that 330 share a single cause.
- "Delete them, they failed." >> Each one is a customer's document that never became searchable.
```
