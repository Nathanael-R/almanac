---
title: Graceful shutdown: cut nobody off
stage: Fit for a server
file: drain.py
gives: A server that finishes its answers before it goes
prod: An AI answer takes 5 to 60 seconds, but a normal web server only waits a few before it shuts down. Until somebody builds this, each release cuts off dozens of answers.
deep: deployment#Releasing | reliability#Timeouts that cooperate
---
You release a new version. The platform sends each old copy a signal called `SIGTERM`, which means: "Please stop." If it is still running after 30 seconds, it is switched off by force.

A normal web page is delivered in a tenth of a second, so hardly anybody notices. But an AI answer takes 5 to 60 seconds. If the program stops immediately, dozens of people see half a sentence, at every release.

## Four steps

1. Say "not ready", so that nothing new is sent.
2. Refuse whatever still arrives.
3. **Finish** what is running.
4. Leave.

This is called [[graceful-shutdown]]. It is like a shop that closes: the door is locked, but whoever is inside may still pay.

## Count who is inside

For step 3 you have to know how many requests are running. That is a counter: plus one when entering, minus one when leaving. But several requests run at the same time, and that is dangerous. `x += 1` consists of three steps: read, add, write.

```python
counter = 5
a = counter
b = counter
counter = a + 1
counter = b + 1
print("two came in, the counter says", counter)
```

```output
two came in, the counter says 6
```

Both have read the 5, and both write 6. One is lost. This is a [[race-condition]], and it happens rarely, only under load, and never when you are looking.

A **lock** helps. Whoever is inside the `with` block is alone there, and the others wait:

```python
import threading

lock = threading.Lock()
counter = 5
with lock:
    counter += 1
with lock:
    counter += 1
print(counter)
```

```output
7
```

## Do not wait for ever

One request may hang. If you wait for it, the platform loses patience and switches everything off by force. So give up a little earlier yourself, after 25 of the 30 seconds.

```predict
Q: `wait` gets the clock and the function for sleeping as parameters. Why?
- Because Python's clock is not exact >> It is exact enough.
+ So that a test does not have to wait 25 seconds >> The test hands over a make-believe clock that jumps ahead. You have met the idea before: whatever is awkward comes in from outside.
- So that the user can set the time >> They never see it.
```

```build
=== task
1. `enter` must refuse new requests as soon as `stopping` is true.
2. `wait` must give up and return `False` when `limit` seconds have passed. `began` is the time at the start.
=== starter
import threading
import time

class Drain:
    def __init__(self):
        self.running, self.stopping = 0, False
        self._lock = threading.Lock()

    def enter(self) -> bool:
        with self._lock:
            if self.running < 0:
                return False
            self.running += 1
            return True

    def leave(self) -> None:
        with self._lock:
            self.running -= 1

    def stop(self) -> None:
        with self._lock:
            self.stopping = True

    def wait(self, limit: float = 25, clock=time.monotonic, sleep=time.sleep) -> bool:
        began = clock()
        while self.running > 0:
            if False:
                return False
            sleep(0.1)
        return True
=== lines
if self.running < 0: :: While stopping, new requests must be turned away. Otherwise it never gets empty.
if False: :: One request that hangs, and the server never stops. The platform then kills it, together with everything else.
=== check
Counts :: _d(2).running == 2
Takes nothing new while stopping :: _late() == (False, 1) :: `if self.stopping: return False`
Leaves when empty :: _wait(ends_at=5) == (True, 5)
Gives up at the limit :: _wait(ends_at=99) == (False, 25) :: compare with `limit`
Nothing running, nothing to wait for :: Drain().wait(25, lambda: 0, None)
=== helpers
def _d(n): d = Drain(); [d.enter() for _ in range(n)]; return d
def _late(): d = _d(1); d.stop(); return d.enter(), d.running
def _wait(ends_at):
    d, t = _d(1), [0]
    def sleep(s):
        t[0] += 1
        if t[0] == ends_at: d.leave()
        if t[0] > 200: raise RuntimeError("waits forever")
    d.stop(); return d.wait(25, lambda: t[0], sleep), t[0]
=== hint
`if self.stopping: return False`, and in the loop `if clock() - began >= limit: return False`.
=== solution
import threading
import time

class Drain:
    def __init__(self):
        self.running, self.stopping = 0, False
        self._lock = threading.Lock()

    def enter(self) -> bool:
        with self._lock:
            if self.stopping:
                return False
            self.running += 1
            return True

    def leave(self) -> None:
        with self._lock:
            self.running -= 1

    def stop(self) -> None:
        with self._lock:
            self.stopping = True

    def wait(self, limit: float = 25, clock=time.monotonic, sleep=time.sleep) -> bool:
        began = clock()
        while self.running > 0:
            if clock() - began >= limit:
                return False
            sleep(0.1)
        return True
```

## What you have now

A server that closes like a good shop. Nobody notices the release any more.

So the program can be replaced while people are using it. But it has a database, and that one stays.
