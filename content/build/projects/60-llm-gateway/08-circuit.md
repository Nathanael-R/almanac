---
title: The circuit breaker: stop knocking on a dead door
stage: Stays up
file: circuit.py
gives: An outage costs a few slow requests instead of all of them
prod: If a breaker keeps opening and closing, the limit is too tight, or it's counting errors that were the caller's fault. Show its state on the dashboard, so that people can see "Alpha open since 14:02" and stop guessing.
deep: reliability#Circuit breakers and fallbacks | incidents#Eight you will meet
---
Alpha has been down for ten minutes. Still, every request first waits until Alpha does not answer, tries again, and only then goes to Beta. Everybody gets an answer, ten seconds late. For an hour. Your gateway learns nothing from what it has just experienced.

A [[circuit-breaker]] remembers. You may know it from ContextTrace. Here is a short reminder of its three states:

| State | What happens | Ends when |
|---|---|---|
| **closed** | requests go through | there are too many failures in a row |
| **open** | this provider is skipped | the rest time is over |
| **half-open** | exactly **one** request may test it | it works: closed. It fails: open |

## Why only one?

After 30 seconds, a hundred requests are waiting. If all of them are let through, a provider that is just getting up is knocked down again. So the first caller gets permission, and the breaker notes that a test is running:

```python
testing = False
for caller in ["first", "second", "third"]:
    allowed = not testing
    testing = True
    print(caller, "may go:", allowed)
```

```output
first may go: True
second may go: False
third may go: False
```

## Failures in a row

A success sets the count back to zero. Without this, five failures spread over a month would be enough to open it. Here is the finished breaker at work:

```python
from circuit import Breaker
from world import Clock

clock = Clock(0.0)
b = Breaker(clock, limit=2, rest=30)
b.record(False)
b.record(False)
print("at 0 s: ", b.state(), b.allow())
clock.sleep(30)
print("at 30 s:", b.state(), b.allow(), b.allow())
b.record(True)
print("test ok:", b.state())
```

```output
at 0 s:  open False
at 30 s: half-open True False
test ok: closed
```

```predict
Q: A team sends 20 requests that are too long, and Alpha rejects all of them. Should the breaker open?
- Yes, 20 failures are 20 failures >> Then one team's mistake switches Alpha off for everybody.
+ No, Alpha is healthy >> It answered properly, with "no". Only failures *of the provider* count. The next file decides what to report here.
```

```build
=== task
1. `state` returns `"closed"`, `"open"`, or `"half-open"` once `rest` seconds have passed.
2. `allow`: always when closed. Never when open. When half-open, only the first caller, until `record` is called. Note it in `testing`.
3. `record(True)` closes the breaker and forgets everything. `record(False)` counts, and opens it if the limit is reached or if this was the test.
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

## What you have now

A memory for each provider. With ten gateway servers there are ten of them, and each learns about the outage by itself. That sounds wasteful, but it is usually right: a shared memory would be one more thing that can be down.

You now have a list of models, retries, and a breaker. They have to work together.
