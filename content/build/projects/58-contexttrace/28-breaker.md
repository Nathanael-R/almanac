---
title: Stop calling a service that is down
stage: Run it for real
file: breaker.py
node: protect
gives: A provider outage costs seconds, not the whole service
prod: Envoy, Resilience4j, and Polly ship circuit breakers ready-made, and closed/open/half-open is standard incident vocabulary. Without a breaker, a slow LLM provider ties up every worker thread in your API until the rest of your app (even pages that do not use AI) goes down with it.
deep: reliability#Circuit breakers and fallbacks | reliability#Timeouts that cooperate | incidents#First ten minutes
---
The model provider hangs. Each request waits 30 seconds, then fails. Your server can handle 100 at once, so after a few seconds all 100 are waiting, and even the page that lists documents stops. One slow helper has taken everything down: a [[cascading-failure]].

A [[circuit-breaker]] works like a fuse. After a few failures it opens and says no at once. After a while it lets one request through to see whether the service is back.

```play Outage from second 5 to 20
look :: Count the calls that waited for a provider that was down.
check breaker = off :: Use the breaker
pick wait = 6:6 seconds, 2:2 seconds, 15:15 seconds :: Before it tries again
===
from breaker import Breaker
import view
now = [0.0]
b = Breaker(limit=3, wait=wait, clock=lambda: now[0])
waited, rows, start, last = 0, [], 0, None
for s in range(30):
    now[0] = s
    down = 5 <= s < 20
    if breaker and not b.allow(): state = "no at once"
    else:
        state = "waits 30 s" if down else "works"
        waited += 30 if down else 0
        if breaker: b.record(not down)
    if state != last:
        if last: rows.append(("Requests", start, s, last, {"works": "good", "waits 30 s": "bad"}.get(last, "")))
        start, last = s, state
rows.append(("Requests", start, 30, last, {"works": "good", "waits 30 s": "bad"}.get(last, "")))
view.lanes([("Provider", 0, 5, "up", "good"), ("Provider", 5, 20, "down", "bad"), ("Provider", 20, 30, "up", "good")] + rows, end=30)
view.figures([("Time people spent waiting for errors", f"{waited} s", "bad" if waited > 150 else "good")])
```

```build
=== task
Three states. **closed**: calls go through, and `limit` failures in a row open it. **open**: `allow()` is False until `wait` seconds have passed. **half-open**: exactly one trial call. If it works, close. If it fails, open again.
=== starter
import time

class Breaker:
    def __init__(self, limit: int = 5, wait: float = 30, clock=time.monotonic):
        self.limit, self.wait, self.clock = limit, wait, clock
        self.state, self.failures, self.opened = "closed", 0, 0.0

    def allow(self) -> bool:
        return self.state == "closed"

    def record(self, ok: bool) -> None:
        if not ok:
            self.failures += 1
        if self.failures >= self.limit:
            self.state = "open"
=== lines
self.state, self.failures :: Another **state machine**, like the jobs in step 12. *Closed* means working, as with electricity: a closed circuit lets current through. Everyone mixes this up once.
return self.state == "closed" :: Once open, this version never closes again. It has to look at the clock.
self.failures += 1 :: Count failures **in a row**, so a success sets this back to 0. Otherwise five errors spread over a month would open it.
self.state = "open" :: What does the user get now? Options, best first: a second provider, a cached answer, search results without a generated answer, an honest message. Deciding this *before* the outage is the real work. It is called a **fallback**.
=== check
Lets calls through at first :: Breaker().allow()
Opens after enough failures :: (lambda b: ([b.record(False) for _ in range(3)], b.allow())[1])(Breaker(3, 10, clock=lambda: 0)) is False
A success resets the count :: (lambda b: ([b.record(x) for x in (False, False, True, False, False)], b.allow())[1])(Breaker(3, 10, clock=lambda: 0)) is True
Tries once after the wait :: _trial() == (True, False) :: When the wait is over, set `half-open` and return True. In `half-open`, return False.
Closes when the trial works :: _after(True) == (True, True)
Opens again when it fails :: _after(False) == (False, False)
=== helpers
def _open():
    now = [0]
    b = Breaker(2, 10, clock=lambda: now[0])
    b.record(False); b.record(False); now[0] = 11
    return b, now
def _trial():
    b, _ = _open()
    return b.allow(), b.allow()
def _after(ok):
    b, _ = _open()
    b.allow(); b.record(ok)
    return b.allow(), b.allow()
=== hint
In `allow`: if open and `clock() - opened >= wait`, change to half-open and return True. In `record`: success means closed and 0 failures. Failure in half-open, or too many, means open, with `opened = clock()`.
=== solution
import time

class Breaker:
    def __init__(self, limit: int = 5, wait: float = 30, clock=time.monotonic):
        self.limit, self.wait, self.clock = limit, wait, clock
        self.state, self.failures, self.opened = "closed", 0, 0.0

    def allow(self) -> bool:
        if self.state == "open" and self.clock() - self.opened >= self.wait:
            self.state = "half-open"
            return True
        return self.state == "closed"

    def record(self, ok: bool) -> None:
        if ok:
            self.state, self.failures = "closed", 0
            return
        self.failures += 1
        if self.state == "half-open" or self.failures >= self.limit:
            self.state, self.opened = "open", self.clock()
```

```work Ines, on call
"The provider is down. Status page says 40 minutes. What do users see?"
- "A spinner." >> The worst choice. People wait, reload and make the load worse.
+ "Breaker's open, so they get search results with a note that written answers are back later." >> [[graceful-degradation|Degraded]], honest and useful. Most people only needed the passage anyway.
- "A 500 error." >> True, and it helps nobody. Your search still works.
```
