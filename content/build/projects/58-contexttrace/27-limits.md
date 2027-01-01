---
title: Rate limits: share it fairly
stage: Run it for real
file: limits.py
node: protect
gives: One customer's script cannot use up everybody's capacity
prod: The caller gets `429 Too Many Requests` and a `Retry-After` header. The counting usually happens in the gateway or in Redis, so that all your servers share one count.
deep: model-apis#Rate limits | reliability#Overload | reliability#Limits protect you as well
---
A developer at Globex has a bug in a loop, and the program asks 50 questions a second. Your provider allows a certain number of requests per minute, for **all** your customers together. After a few seconds it is used up. Now Acme gets errors, although nobody there has done anything wrong. This is known as the [[noisy-neighbour]].

The answer is a [[rate-limit]] for each customer. But a simple "one request per second" would be annoying. Somebody who opens a page with three questions sends three at once, and that is quite normal.

## The bucket with coins

Picture a bucket. It holds, say, 5 coins, and gets a new one every second. Each request takes a coin. If the bucket is empty, you have to wait. So short bursts are possible, but not permanent ones. This is a [[token-bucket]].

Nobody has to fill the bucket every second. It is enough to calculate, when the next request comes, how much has been added since the last one:

```python
size, refill = 5, 1.0
coins, last = 0, 100.0
for now in [100.5, 103.0, 500.0]:
    print(now, "->", min(size, coins + (now - last) * refill))
```

```output
100.5 -> 0.5
103.0 -> 3.0
500.0 -> 5
```

`min` makes sure that the bucket does not overflow. Otherwise somebody who has been quiet all night would have thousands of coins in the morning, and could send everything at once.

## Say how long to wait

"No" is only half of an answer. If you know what is missing and how fast it comes in, you also know when it is enough:

```python
coins, cost, refill = 0.4, 1, 0.5
print("wait", (cost - coins) / refill, "seconds")
```

```output
wait 1.2 seconds
```

The other side can then wait exactly that long. In lesson 13 you wrote the client that does.

```predict
Q: Your service runs on four servers, and each has its own bucket for each customer in memory. What is the real limit?
- The limit you have set >> Each server counts only its own requests.
+ Four times as much >> Four servers, four buckets. For a common limit, the count has to be in one place that all of them use, usually Redis.
- A quarter of it >> The other way round.
```

```build
=== task
Complete `take(cost)`:

1. Calculate the coins earned since `self.last`, never more than `size`, and set `self.last` to now.
2. If there are enough, take them, and return `(True, 0)`.
3. Otherwise return `(False, seconds)` with the time until there are enough.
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

## What you have now

Now each customer gets a fair share. With AI, it makes sense to count tokens and not requests, because one question with a long document costs as much as a hundred short ones. That is what `cost` is for.

This protects you from your customers. Now for protection from your provider.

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

```work Dele, platform
"We run four copies of the API. Is your [[rate-limit|limiter]] per process?"
- "Yes, so each customer gets the limit." >> Four copies, four buckets: they get four times the limit.
+ "Right now, yes, which means four times the limit. The bucket has to move to Redis." >> Memory inside a process is not shared. The same goes for caches and circuit breakers.
- "We should only run one copy." >> Then every deployment and every crash is an outage.
```
