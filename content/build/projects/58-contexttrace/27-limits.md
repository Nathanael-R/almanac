---
title: Share it fairly
stage: Run it for real
file: limits.py
node: protect
gives: One customer's script cannot use up everybody's capacity
prod: The caller gets `429 Too Many Requests` and a `Retry-After` header. The counting usually happens in the gateway or in Redis, so that all your servers share one count.
deep: model-apis#Rate limits | reliability#Overload | reliability#Limits protect you as well
---
Someone at Globex writes a loop with a bug, and it asks 50 questions a second. Your provider's limit is shared by all your customers, so Acme gets errors for Globex's mistake. This is the [[noisy-neighbour|noisy neighbour]]. The cure is a [[rate-limit]] for each customer.

The usual kind is a [[token-bucket]]: a bucket with a few coins, refilled steadily. Each request takes one. An empty bucket means wait.

```play Send some requests
look :: Note the first second. Why does it let more through than the others?
pick speed = 3:A busy person, 1:A calm person, 10:A script gone wild :: Who sends
pick size = 5:Small, 20:Large :: The bucket
===
refill = 1
from limits import Bucket
import view
now = [0.0]
b = Bucket(size, refill, clock=lambda: now[0])
rows = []
for s in range(8):
    ok = 0
    for i in range(speed):
        now[0] = s + i / speed
        ok += b.take()[0]
    rows.append((f"second {s + 1}", ok / speed, f"{ok} of {speed}", "good" if ok == speed else ""))
view.bars(rows, "Requests let through")
view.say("A full bucket allows a short burst. After that, the refill sets the pace.")
```

```build
=== task
Finish `take`. Add the coins earned since last time, never above `size`. If enough are there, take them and return `(True, 0)`. Otherwise return `(False, seconds until there are enough)`.
=== starter
import time

class Bucket:
    def __init__(self, size: float, refill: float, clock=time.monotonic):
        self.size, self.refill, self.clock = size, refill, clock
        self.coins, self.last = size, clock()

    def take(self, cost: float = 1) -> tuple[bool, float]:
        if self.coins >= cost:
            self.coins -= cost
            return True, 0
        return False, 0
=== lines
time.monotonic :: A clock that only runs forwards. `time.time` can jump when the computer corrects itself, and your limiter would hand out a fortune or nothing.
self.coins, self.last = :: No background job fills the bucket. When someone asks, you work out what has been earned since. This is **lazy evaluation**, and it costs nothing while nobody asks.
cost: float = 1 :: For AI, count **tokens**, not requests. One question with a 100,000-token document costs as much as two hundred short ones. Providers limit both: RPM is requests per minute, TPM is tokens per minute.
return False, 0 :: "No" is half an answer. Tell them when to come back: `429` with a `Retry-After` header. Your own `next_step` from step 13 respects exactly that.
=== check
Allows a burst up to its size :: [x[0] for x in _burst(3, 4)] == [True, True, True, False]
Refills with time :: _later(1.0)[0] is True :: `earned = (now - self.last) * self.refill`
Never holds more than its size :: _idle() == 3 :: `min(self.size, …)`
Says how long to wait :: abs(_burst(1, 2)[1][1] - 0.5) < 1e-9 :: `(cost - self.coins) / self.refill`
Big requests cost more :: (lambda b: (b.take(4)[0], b.take(4)[0]))(Bucket(5, 1, clock=lambda: 0)) == (True, False)
=== helpers
def _burst(size, n):
    b = Bucket(size, 2, clock=lambda: 0)
    return [b.take() for _ in range(n)]
def _later(t):
    now = [0]
    b = Bucket(1, 1, clock=lambda: now[0])
    b.take(); now[0] = t
    return b.take()
def _idle():
    now = [0]
    b = Bucket(3, 1, clock=lambda: now[0])
    now[0] = 1000
    return sum(b.take()[0] for _ in range(10))
=== hint
First lines of `take`: `now = self.clock()`, then `self.coins = min(self.size, self.coins + (now - self.last) * self.refill)`, then `self.last = now`.
=== solution
import time

class Bucket:
    def __init__(self, size: float, refill: float, clock=time.monotonic):
        self.size, self.refill, self.clock = size, refill, clock
        self.coins, self.last = size, clock()

    def take(self, cost: float = 1) -> tuple[bool, float]:
        now = self.clock()
        self.coins = min(self.size, self.coins + (now - self.last) * self.refill)
        self.last = now
        if self.coins >= cost:
            self.coins -= cost
            return True, 0
        return False, (cost - self.coins) / self.refill
```

```work Dele, platform
"We run four copies of the API. Is your [[rate-limit|limiter]] per process?"
- "Yes, so each customer gets the limit." >> Four copies, four buckets: they get four times the limit.
+ "Right now, yes, which means four times the limit. The bucket has to move to Redis." >> Memory inside a process is not shared. The same goes for caches and circuit breakers.
- "We should only run one copy." >> Then every deployment and every crash is an outage.
```
