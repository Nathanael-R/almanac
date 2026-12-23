---
title: Stop knocking on a dead door
stage: Stays up
file: circuit.py
gives: An outage costs a few slow requests instead of all of them
prod: Watch for breakers that open and close all day ("flapping"): the limit is too tight, or it counts errors that are the caller's fault. A breaker's state belongs on the dashboard. "Alpha open since 14:02" ends many discussions.
deep: reliability#Circuit breakers and fallbacks | incidents#Eight you will meet
---
Alpha is down. Every request first waits for Alpha to time out and only then goes to Beta. Everyone gets an answer, ten seconds late, for an hour. Retrying makes it worse.

A [[circuit-breaker]] remembers. It has three states:

| State | What happens | Leaves when |
|---|---|---|
| **closed** | requests go through | too many failures in a row |
| **open** | nothing goes through, we skip this provider | the rest time is over |
| **half-open** | exactly **one** request may test it | it works → closed, it fails → open |

```predict
Q: The breaker counts failures. A team sends 20 requests that are too long, and all are rejected. Should it open?
- Yes, 20 failures are 20 failures >> Then one team's mistake switches Alpha off for everybody.
+ No, Alpha is healthy >> It answered properly, with "no". Only failures *of the provider* count. The next file decides what to report here.
```

```build
=== task
`allow` says whether a request may go. After `limit` failures in a row the breaker opens for `rest` seconds. Then `allow` is true for **one** caller until `record` tells how it went. A success closes it and forgets the failures. A failed test opens it for another full rest. `state` returns `"closed"`, `"open"` or `"half-open"`.
=== starter
class Breaker:
    def __init__(self, clock, limit: int = 5, rest: float = 30.0):
        self.clock, self.limit, self.rest = clock, limit, rest
        self.failures, self.opened, self.testing = 0, None, False

    def state(self) -> str:
        return "open" if self.opened is not None else "closed"

    def allow(self) -> bool:
        if self.opened is None:
            return True
        return self.clock() - self.opened >= self.rest

    def record(self, ok: bool) -> None:
        if not ok:
            self.failures += 1
        if self.failures >= self.limit:
            self.opened = self.clock()
=== lines
return self.clock() - self.opened >= self.rest :: After the rest time everybody is let in at once. A provider that is just getting up is knocked down again. Let one through, and remember that it is under way in `testing`.
self.failures += 1 :: A success never resets the count. Five failures spread over a month would open it.
=== check
It opens after a row of failures :: _b("fff").allow() is False and _b("ff").allow() is True
A success clears the count :: _b("ffoff").state() == "closed"
It rests :: _after("fff", 29)[0] == "open"
Then one test, not a crowd :: _after("fff", 30)[1] == [True, False, False]
It says so :: _after("fff", 30)[0] == "half-open"
A good test closes it :: _test(True) == ("closed", True)
A bad test means a full rest :: _test(False) == ("open", False)
=== helpers
from world import Clock
def _b(s, c=None):
    b = Breaker(c or Clock(0.0), 3, 30.0)
    for x in s: b.record(x == "o")
    return b
def _after(s, t):
    c = Clock(0.0); b = _b(s, c); c.sleep(t); st = b.state(); return st, [b.allow() for _ in range(3)]
def _test(ok):
    c = Clock(0.0); b = _b("fff", c); c.sleep(30); b.allow(); b.record(ok); c.sleep(29); return b.state(), b.allow()
=== hint
`allow`: closed → True. Open and still resting, or somebody is `testing` → False. Otherwise set `testing = True` and return True. `record(True)` resets all three fields. `record(False)` opens if `testing` or the count is reached, and clears `testing`.
=== solution
class Breaker:
    def __init__(self, clock, limit: int = 5, rest: float = 30.0):
        self.clock, self.limit, self.rest = clock, limit, rest
        self.failures, self.opened, self.testing = 0, None, False

    def state(self) -> str:
        if self.opened is None:
            return "closed"
        return "half-open" if self.clock() - self.opened >= self.rest else "open"

    def allow(self) -> bool:
        if self.opened is None:
            return True
        if self.state() == "open" or self.testing:
            return False
        self.testing = True
        return True

    def record(self, ok: bool) -> None:
        if ok:
            self.failures, self.opened, self.testing = 0, None, False
            return
        self.failures += 1
        if self.testing or self.failures >= self.limit:
            self.opened = self.clock()
        self.testing = False
```

**One breaker per provider, in each server.** With ten gateway servers there are ten breakers, and each learns about the outage by itself. That sounds wasteful, and it is usually right: sharing the state needs a database call on every request, and one more thing that can be down.
