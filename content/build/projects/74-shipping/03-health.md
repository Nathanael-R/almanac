---
title: Health checks: alive is not ready
stage: Fit for a server
file: health.py
gives: Two honest answers for the system that runs your servers
prod: People mix these two up, and it has caused some big outages. The database has trouble for ten seconds, and the platform restarts every healthy server at once.
deep: deployment#A small, good production setup
---
Your program does not simply run "on a server". A platform starts several copies of it, watches them, and replaces them. For this, it asks each copy regularly how it is. There are two different questions:

- **Are you alive?** ([[liveness]]) If not, it is stopped and started again.
- **Are you ready?** ([[readiness]]) If not, it gets no requests for the moment, but keeps running.

They sound alike, and confusing them has caused large outages.

```predict
Q: The database is not reachable for ten seconds. Your three servers answer the question "Are you alive?" with "no", because they need the database. What happens?
- Nothing, after ten seconds everything is fine again >> What does the platform do with something that is not alive?
+ All three are killed and restarted at once, although nothing is wrong with them >> From ten seconds without a database, it becomes minutes without a service. Would a restart help the database? No. So this belongs to "ready".
- The database is restarted >> The platform knows nothing about the database.
```

So "alive" asks nobody at all. If the program can answer, it is alive.

## Check what you need

For "ready", you check the things without which no answer is possible. Each check is a function. It can say no in two ways: it returns something false, or it raises an error:

```python
def database():
    raise TimeoutError("no answer")

checks = {"key": lambda: True, "disk": lambda: False, "database": database}
for name, check in checks.items():
    try:
        print(name, "ok" if check() else "failed")
    except Exception as e:
        print(name, "failed with", type(e).__name__)
```

```output
key ok
disk failed
database failed with TimeoutError
```

Catch **every** kind of error here. You cannot know in advance how something will break, and a health check that crashes itself helps nobody.

## The answer is a number

The platform does not read any text. It looks at the [[status-code]]: 200 means yes, and 503 means "not at the moment". The names of the failed checks are for people:

```python
from health import alive, ready

print(alive())
print(ready({"db": lambda: False, "key": lambda: True}, stopping=False))
```

```output
(200, {'status': 'alive'})
(503, {'status': 'not ready', 'failed': ['db']})
```

There is a third reason for not being ready: the program is about to stop. Then the checks do not matter any more.

```build
=== task
In `ready`, two cases are missing:

1. If `stopping` is true, the answer is 503 at once, without running the checks.
2. Only `ValueError` is caught. A check may fail in any way.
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

## What you have now

Two honest answers for the platform. In the experiment, the database is gone for 20 seconds. Look at what happens in each case.

Stopping has been mentioned. It is harder than it sounds.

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
