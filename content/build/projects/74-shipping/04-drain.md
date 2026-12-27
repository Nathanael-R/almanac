---
title: Stop without cutting anybody off
stage: Fit for a server
file: drain.py
gives: A server that finishes its answers before it goes
prod: An AI answer takes 5 to 60 seconds, but a normal web server only waits a few before it shuts down. Until somebody builds this, each release cuts off dozens of answers.
deep: deployment#Releasing | reliability#Timeouts that cooperate
---
You release. The platform sends each old copy a signal, `SIGTERM`: "please stop". After a grace period, often 30 seconds, it pulls the plug.

In between, do this: say "not ready", take nothing new, finish what is running, then leave. That is a [[graceful-shutdown]]. For this you have to know how many requests are running right now.

Several requests run at the same time, so two could change the counter in the same moment, and one change would be lost. That is a [[race-condition]]. The `Lock` lets only one in at a time.

```build
=== task
`Drain`: `enter()` returns False if stopping, otherwise it counts one more and returns True. `leave()` counts one less. `stop()` begins stopping. `wait(limit, clock, sleep)` waits until nothing is running, and returns True, or False when `limit` seconds are over.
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
