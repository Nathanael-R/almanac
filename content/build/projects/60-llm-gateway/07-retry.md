---
title: Try again, but not forever
stage: Stays up
file: retry.py
gives: Short hiccups disappear before anyone notices
prod: Agree on **one** place that retries. If the app tries 3 times, the gateway 3 times and the SDK 3 times, one failing request becomes 27. Gateways therefore often retry just once, and then move on to another provider.
deep: reliability#Retries | reliability#Timeouts that cooperate
---
A provider that says "overloaded" is often fine a second later. So we try again, but with three limits:

- **Only what can pass.** A request that is too long will still be too long.
- **Longer waits, with some randomness.** Otherwise a thousand clients come back in the same moment and knock the provider over again: a [[retry-storm]].
- **A deadline.** The caller gives up after 30 seconds. Work done after that is paid for and thrown away.

```build
=== task
Call `call(seconds_left)` up to `tries` times. Retry only if `can_retry`. Before try n+1 wait a random time between 0 and `0.5 * 2 ** (n - 1)` (use `rand()`), but never less than `retry_after`. If that wait would pass the `deadline` (a point on the `clock`), do not wait: raise the error you have.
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

`clock` and `rand` are handed in instead of imported. That is why the checks can simulate thirty seconds in no time and get the same result on every run. Passing in what you cannot control is called **dependency injection**, and it is the main reason some code can be tested and some cannot.
