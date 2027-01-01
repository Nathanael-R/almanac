---
title: Retries: try again, but not forever
stage: Stays up
file: retry.py
gives: Short hiccups disappear before anyone notices
prod: Pick **one** place to do the retrying. If the app, the gateway and the SDK each try 3 times, one failed request becomes 27. Many gateways retry once and then switch to another provider.
deep: reliability#Retries | reliability#Timeouts that cooperate
---
A provider says "I am overloaded". A second later, it often works. So trying again is worthwhile. But if you do it without thinking, you make an outage worse, and keep the caller waiting for something that they have long given up on. So there are three limits.

## 1. Only what can pass

A request that is too long will still be too long. `can_retry` from the first lesson decides this.

## 2. Wait longer each time, with some chance

If a thousand clients come back at the same moment, they knock over the provider again. That is a [[retry-storm]]. So the waiting time doubles, and each client waits a random part of it. See what the second try looks like for five of them:

```python
import random

random.seed(1)
for attempt in [1, 2, 3]:
    longest = 0.5 * 2 ** (attempt - 1)
    print(f"after try {attempt}, at most {longest}s:", [round(longest * random.random(), 2) for _ in range(5)])
```

```output
after try 1, at most 0.5s: [0.07, 0.42, 0.38, 0.13, 0.25]
after try 2, at most 1.0s: [0.45, 0.65, 0.79, 0.09, 0.03]
after try 3, at most 2.0s: [1.67, 0.87, 1.52, 0.0, 0.89]
```

If the provider says itself how long to wait (`retry_after`), do not come back earlier.

## 3. A deadline

The caller waits 30 seconds, and then gives up. Whatever you do after that is paid for and thrown away. So a **deadline** is a point in time, and not a duration. Each try gets what is left:

```python
from world import Clock

clock = Clock(now=100.0)
deadline = clock() + 30
clock.sleep(12)
print("left:", deadline - clock())
print("a wait of 20 seconds still fits:", clock() + 20 < deadline)
```

```output
left: 18.0
a wait of 20 seconds still fits: False
```

This `Clock` can be moved forward by hand. Because the clock and the random numbers are handed to the function, a test can simulate 30 seconds in no time, with the same result on every run. This is called **dependency injection**, a big name for "pass in what you cannot control".

```predict
Q: The app, the gateway and the provider's library each try 3 times. How often is a broken provider called for one question?
- 9 times >> You are adding. Each attempt of the outer one starts all attempts of the inner one.
+ 27 times >> 3 × 3 × 3. So retries belong in **one** place, and that is here.
- 3 times >> Only if the other two were switched off.
```

```build
=== task
`with_retries(call, tries, deadline, clock, rand)` calls `call(seconds_left)` up to `tries` times.

1. Give each try `deadline - clock()`.
2. After an error, calculate the wait: `0.5 * 2 ** (n - 1) * rand()`, but not less than `retry_after`.
3. Raise the error if this was the last try, if `can_retry` says no, or if the wait would reach the deadline.
4. Otherwise `clock.sleep(wait)`, and go on.
=== starter
from errors import GatewayError, can_retry

def with_retries(call, tries: int, deadline: float, clock, rand):
    for n in range(1, tries + 1):
        try:
            return call(30.0)
        except GatewayError as e:
            clock.sleep(0.5)
=== lines
return call(30.0) :: Every try gets the full 30 seconds, so three tries can take 90. Give it what is left: `deadline - clock()`.
clock.sleep(0.5) :: Always the same wait, for every error, and also after the last try. When the loop ends, the function returns `None`, and the real reason is lost.
=== check
The second try helps :: _run([_busy(), "ok"])[0] == "ok"
Pointless errors are not repeated :: _run([GatewayError(400, "rejected", "x"), "ok"])[0] == "rejected"
It gives up with the real reason :: _run([_busy()] * 9)[:2] == ("provider_error", 3)
Waits grow :: _run([_busy()] * 9)[2] == [0.5, 1.0]
Waits are spread out :: _run([_busy()] * 9, rand=lambda: 0.5)[2] == [0.25, 0.5]
It respects retry_after :: _run([_busy(4.0), "ok"])[2] == [4.0]
It never waits past the deadline :: _run([_busy(4.0), "ok"], left=3.0) == ("provider_error", 1, [])
Each try knows how long it has :: _left() == [10.0, 9.5]
=== helpers
from world import Clock
def _busy(after=None): return GatewayError(502, "provider_error", "x", after)
def _run(script, left=30.0, rand=lambda: 1.0):
    c, waits, calls, script = Clock(0.0), [], [], list(script)
    real = c.sleep; c.sleep = lambda s: (waits.append(s), real(s))
    def call(seconds):
        calls.append(seconds); x = script.pop(0)
        if isinstance(x, Exception): raise x
        return x
    try: out = with_retries(call, 3, left, c, rand)
    except GatewayError as e: out = e.code
    return out, len(calls), waits
def _left():
    c, seen = Clock(0.0), []
    def call(s):
        seen.append(s)
        if len(seen) == 1: raise _busy()
    with_retries(call, 3, 10.0, c, lambda: 1.0); return seen
=== hint
In the `except`: compute `wait = max(0.5 * 2 ** (n - 1) * rand(), e.retry_after or 0)`. Then `if n == tries or not can_retry(e) or clock() + wait >= deadline: raise`.
=== solution
from errors import GatewayError, can_retry

def with_retries(call, tries: int, deadline: float, clock, rand):
    for n in range(1, tries + 1):
        try:
            return call(deadline - clock())
        except GatewayError as e:
            wait = max(0.5 * 2 ** (n - 1) * rand(), e.retry_after or 0)
            if n == tries or not can_retry(e) or clock() + wait >= deadline:
                raise
            clock.sleep(wait)
```

## What you have now

Short faults disappear before anybody notices them. And if it does not work, the caller gets the real reason, in time.

With a longer outage, however, this makes things slower: now every request waits for several failed tries. The gateway needs a memory.
