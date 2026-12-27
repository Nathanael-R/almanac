---
title: Alive is not ready
stage: Fit for a server
file: health.py
gives: Two honest answers for the system that runs your servers
prod: People mix these two up, and it has caused some big outages. The database has trouble for ten seconds, and the platform restarts every healthy server at once.
deep: deployment#A small, good production setup
---
Your program does not run on "a server". A platform starts several copies, watches them and replaces them. It asks each copy two different questions:

- **Are you alive?** If not, it is killed and started again. ([[liveness]])
- **Are you ready?** If not, it gets no requests for now, but keeps running. ([[readiness]])

The database is away. Would a restart help? No. So this belongs to "ready", not to "alive".

```build
=== task
`alive()` returns `(200, {"status": "alive"})`. `ready(checks, stopping)` runs each check, a function that returns something true or raises an error. All good: `(200, {"status": "ready", "failed": []})`. Otherwise 503, `"not ready"`, and the names of the failed checks. When `stopping`, it is never ready, and the checks do not run.
=== starter
def alive() -> tuple[int, dict]:
    return 200, {"status": "alive"}

def ready(checks: dict, stopping: bool) -> tuple[int, dict]:
    if False:
        return 503, {"status": "stopping", "failed": []}
    failed = []
    for name, check in checks.items():
        try:
            if not check():
                failed.append(name)
        except ValueError:
            failed.append(name)
    if failed:
        return 503, {"status": "not ready", "failed": failed}
    return 200, {"status": "ready", "failed": []}
=== lines
except ValueError: :: A check can fail in any way: no connection, a timeout, a wrong password. A health check that crashes itself tells nobody anything.
if False: :: A server that is about to stop must say so. Otherwise it gets new requests until the last moment.
=== check
Alive asks nobody :: alive() == (200, {"status": "alive"})
Ready when all is well :: ready({"db": lambda: True}, False) == (200, {"status": "ready", "failed": []})
Names what fails :: ready({"db": lambda: False, "key": lambda: True}, False) == (503, {"status": "not ready", "failed": ["db"]})
Survives any error :: ready({"db": _broken}, False)[1]["failed"] == ["db"] :: `except Exception:`
Not ready while stopping :: ready({"db": lambda: True}, True)[0] == 503
=== helpers
def _broken(): raise ConnectionError("no database")
=== hint
`except Exception:` and `if stopping:`.
=== solution
def alive() -> tuple[int, dict]:
    return 200, {"status": "alive"}

def ready(checks: dict, stopping: bool) -> tuple[int, dict]:
    if stopping:
        return 503, {"status": "stopping", "failed": []}
    failed = []
    for name, check in checks.items():
        try:
            if not check():
                failed.append(name)
        except Exception:
            failed.append(name)
    if failed:
        return 503, {"status": "not ready", "failed": failed}
    return 200, {"status": "ready", "failed": []}
```

```play The database is away for 20 seconds
pick where = ready:In the readiness check, alive:In the liveness check :: The team asks for the database
look :: Same trouble, same code, one line in a different place.
===
import view
if where == "ready":
    view.lanes([("Database", 10, 30, "away", "bad"), ("Server A", 0, 10, "answers", "good"), ("Server A", 10, 30, "waits"), ("Server A", 30, 90, "answers", "good"), ("Server B", 0, 10, "answers", "good"), ("Server B", 10, 30, "waits"), ("Server B", 30, 90, "answers", "good")], "Seconds", end=90)
    view.say("20 seconds without answers. Everything returns by itself.", "good")
else:
    view.lanes([("Database", 10, 30, "away", "bad"), ("Server A", 0, 10, "answers", "good"), ("Server A", 10, 75, "killed, starts again, killed…", "bad"), ("Server A", 75, 90, "answers", "good"), ("Server B", 0, 10, "answers", "good"), ("Server B", 10, 75, "killed, starts again, killed…", "bad"), ("Server B", 75, 90, "answers", "good")], "Seconds", end=90)
    view.say("20 seconds of trouble became 65, because healthy servers were killed.", "bad")
```
