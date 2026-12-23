---
title: No team can crowd out the others
stage: Nobody spends it all
file: buckets.py
gives: One team's burst slows down that team only
prod: Providers limit you in tokens **and** requests per minute, for your whole company. So the sum of the teams' limits is usually set above the provider's limit, because they are rarely busy together. With several servers the buckets live in Redis, changed by a small script so that it happens in one step.
deep: reliability#Limits protect you as well | architecture#The gateway
---
A budget protects the month. It does not protect the next minute. The data team starts a job with 5,000 documents, the provider's limit is reached in seconds, and now the *support chat* gets errors. That is the [[noisy-neighbour]] problem.

Picture a bucket for each team. It holds as many coins as the team may use in a minute, and refills all the time. A request takes coins, one per token. Not enough coins? Then the bucket can say exactly how long to wait. This is a [[token-bucket]].

```build
=== task
Each team's bucket starts full with `per_minute` coins, and refills at that rate per minute, never above full. `take` returns 0 and takes the coins, or takes nothing and returns the seconds until there are enough. A request larger than a full bucket can never pass: return `math.inf`. `give_back` puts coins back, never above full.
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

There is no background job that refills the buckets. The coins are worked out from the time that passed, only when somebody asks. You will meet this trick often: **store when, compute how much**.
