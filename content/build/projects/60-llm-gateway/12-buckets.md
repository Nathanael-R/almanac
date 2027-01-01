---
title: Token buckets: no team crowds out the others
stage: Nobody spends it all
file: buckets.py
gives: One team's burst slows down that team only
prod: Providers limit both tokens **and** requests per minute, for your whole company. You can usually give teams more in total than the provider allows, because they're rarely all busy at once. With several servers, keep the buckets in Redis and update them with a small script, so it happens in one step.
deep: reliability#Limits protect you as well | architecture#The gateway
---
The data team starts a job with 5,000 documents. It has enough budget. But the provider allows your company only a certain number of tokens per minute, and after a few seconds they are used up. Now the **support chat** gets errors, although it has done nothing. This is the [[noisy-neighbour]].

So each team needs a limit per minute as well. You know the picture of the [[token-bucket]] from ContextTrace: a bucket with coins, that fills up again steadily. Here one coin is one token.

## Store when, calculate how much

No background job has to fill anything. Store how many coins there were, and **when**. The rest follows from the time that has passed:

```python
full = 600
coins, at = 100, 0
for now in [0, 10, 30, 36_000]:
    print(f"after {now} s:", min(full, coins + (now - at) * full / 60))
```

```output
after 0 s: 100.0
after 10 s: 200.0
after 30 s: 400.0
after 36000 s: 600
```

With 600 a minute, that is 10 a second. `min` keeps the bucket from overflowing. Without it, a team that has slept all night would have ten hours' worth of coins, and send everything at nine o'clock.

You will meet this trick often in programming: do not store something that can be calculated from the time.

## The exact waiting time

```python
have, need, per_minute = 40, 100, 600
print((need - have) / (per_minute / 60), "seconds")
```

```output
6.0 seconds
```

Never answer "come back in a minute" to everybody, or they will all come back at the same moment. And if a request is larger than the full bucket, it can never pass, no matter how long it waits. This has to be a different answer: infinity, in Python `math.inf`.

```predict
Q: `take` subtracts the coins even if the answer is no. A client asks again every second. What happens?
- Nothing, no is no >> Look at the number of coins.
+ It falls further and further below zero, and never gets through >> It is punished for asking. A refusal must not cost anything.
- It gets through faster >> The other way round.
```

```build
=== task
1. `_now(team)`: the coins at this moment. A new team starts with a full bucket, and it never gets fuller than full.
2. `take(team, n)`: if `n` is more than a full bucket, return `math.inf`. If there are enough coins, take them and return `0.0`. Otherwise take nothing, and return the seconds until there are enough.
3. `give_back(team, n)`: put coins back, never above full.
=== starter
import math, threading

class Buckets:
    def __init__(self, clock, per_minute: int = 100_000):
        self.clock, self.per_minute, self.lock = clock, per_minute, threading.Lock()
        self.coins = {}

    def _now(self, team: str) -> float:
        coins, at = self.coins.get(team, (0, self.clock()))
        return coins + (self.clock() - at) * self.per_minute / 60

    def take(self, team: str, n: int) -> float:
        with self.lock:
            have = self._now(team)
            self.coins[team] = (have - n, self.clock())
            return 0.0 if have >= n else 60.0

    def give_back(self, team: str, n: int) -> None:
        with self.lock:
            self.coins[team] = (self._now(team) + n, self.clock())
=== lines
self.coins.get(team, (0, :: A new team starts empty, and its very first request is refused.
return coins + (self.clock() - at) :: Without an upper limit a team that slept all night has ten hours of coins, and sends them all at nine o'clock. Use `min(self.per_minute, ...)`.
self.coins[team] = (have - n, self.clock()) :: Takes the coins even when the answer is no. A client that keeps asking goes deeper and deeper below zero, and never gets out.
else 60.0 :: "Come back in a minute" for everybody is a guess, and then everybody comes back at once. Work it out: missing coins divided by coins per second.
=== check
A new team can start :: _b().take("a", 600) == 0
Then it must wait, exactly :: _seq(600, 60)[1] == 6.0
After that wait it works :: _waited() == 0
A refusal costs nothing :: _refused() == 6.0
Sleeping does not save up :: _slept() == [0, 6.0]
Teams do not feel each other :: _two() == 0
Too large for ever :: _b().take("a", 601) == math.inf
Coins can come back, up to full :: _back() == [0, 6.0]
=== helpers
from world import Clock
def _b(c=None): return Buckets(c or Clock(0.0), 600)
def _seq(*ns): b = _b(); return [b.take("a", n) for n in ns]
def _waited():
    c = Clock(0.0); b = _b(c); b.take("a", 600); c.sleep(b.take("a", 60)); return b.take("a", 60)
def _refused():
    b = _b(); b.take("a", 600); [b.take("a", 60) for _ in range(5)]; return b.take("a", 60)
def _slept():
    c = Clock(0.0); b = _b(c); b.take("a", 600); c.sleep(36000); return [b.take("a", 600), b.take("a", 60)]
def _two():
    b = _b(); b.take("a", 600); return b.take("b", 600)
def _back():
    b = _b(); b.take("a", 600); b.give_back("a", 9999); return [b.take("a", 600), b.take("a", 60)]
=== hint
In `take`: first the too-large case, then `if have >= n:` store and return 0, else return `(n - have) / (self.per_minute / 60)` without storing anything.
=== solution
import math, threading

class Buckets:
    def __init__(self, clock, per_minute: int = 100_000):
        self.clock, self.per_minute, self.lock = clock, per_minute, threading.Lock()
        self.coins = {}

    def _now(self, team: str) -> float:
        coins, at = self.coins.get(team, (self.per_minute, self.clock()))
        return min(self.per_minute, coins + (self.clock() - at) * self.per_minute / 60)

    def take(self, team: str, n: int) -> float:
        with self.lock:
            if n > self.per_minute:
                return math.inf
            have = self._now(team)
            if have >= n:
                self.coins[team] = (have - n, self.clock())
                return 0.0
            return (n - have) / (self.per_minute / 60)

    def give_back(self, team: str, n: int) -> None:
        with self.lock:
            self.coins[team] = (min(self.per_minute, self._now(team) + n), self.clock())
```

## What you have now

One team's burst slows down that team only. With several servers, the buckets would be kept in Redis, so that all of them count together.

You now have two questions for each request: is there room, and is there money? Next, they become a layer.
