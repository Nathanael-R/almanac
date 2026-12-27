---
title: A release that takes itself back
stage: Out to the users
file: releasetrain.py
gives: 5%, 25%, 50%, 100%, or back to zero, without a meeting
prod: Teams that release small changes many times a day tend to have fewer outages than teams that do one big release a month. When something breaks, there's less to look through.
deep: deployment#Rolling back, really | incidents
---
Put it together. First a [[smoke-test]]: does the new version answer at all? If not, no user ever sees it. Then in stages, and after each stage the judge speaks.

[[rollback]] must be **boring**: the old version is still running, so you only move the traffic back. No building, no searching for the old code, no discussion. You look for the cause afterwards, in peace.

```predict
Q: At 5%, the new version has clearly more errors. A colleague says: "I know what it is, I'll fix it in ten minutes." What do you do?
- Wait ten minutes >> Users keep getting errors, and quick fixes under stress are often the second mistake.
+ Roll back now, then fix >> Going back takes seconds. The fix comes as a new release and passes all the gates again.
- Go to 25% to get better numbers >> You know enough. More people would suffer for a number.
```

```build
=== task
`release(new, old, call, stages=(5, 25, 50, 100))` returns `{"running", "stages"}`. `call(version, user, number)` is True for a good answer and may raise. First a smoke test with 5 calls to the new version: any exception means that `old` keeps running. Per stage, 4,000 requests from 1,000 users go to `version_for(user, percent)`. Judge the new one with all numbers so far. On `"roll back"`, stop. `"wait"` at the end of a stage also means going back.
=== starter
from canarysplit import judge, version_for

def release(new: str, old: str, call, stages: tuple = (5, 25, 50, 100)) -> dict:
    try:
        for number in range(5):
            call(new, "smoke test", number)
    except KeyError:
        return {"running": old, "stages": []}
    seen = {"old": {"n": 0, "errors": 0}, "new": {"n": 0, "errors": 0}}
    record = []
    for percent in stages:
        for number in range(4000):
            user = f"user-{number % 1000}"
            which = version_for(user, percent)
            seen[which]["n"] += 1
            try:
                good = call(new if which == "new" else old, user, number)
            except Exception:
                good = False
            seen[which]["errors"] += not good
        verdict = judge(seen["old"], seen["new"])
        record.append({"percent": percent, "new": dict(seen["new"]), "verdict": verdict})
        if verdict == "never":
            return {"running": old, "stages": record}
    return {"running": new, "stages": record}
=== lines
if verdict == "never": :: The judge speaks and nobody listens. Everything but "go on" ends the release.
except KeyError: :: The new version does not start, and your release tool crashes as well. Any error in the smoke test means: keep the old one.
=== check
A good one arrives :: release("1.5", "1.4", traffic)["running"] == "1.5" and [s["percent"] for s in release("1.5", "1.4", traffic)["stages"]] == [5, 25, 50, 100]
A bad one goes back :: release("1.6", "1.4", traffic)["running"] == "1.4"
Early, at 5% :: [s["percent"] for s in release("1.6", "1.4", traffic)["stages"]] == [5] :: stop unless the verdict is `"go on"`
One that does not start is never released :: release("1.7", "1.4", traffic) == {"running": "1.4", "stages": []} :: `except Exception:`
Few people met the bug :: release("1.6", "1.4", traffic)["stages"][0]["new"]["errors"] < 30
=== helpers
from world import traffic
=== hint
`except Exception:` in the smoke test, and `if verdict != "go on":` after each stage.
=== solution
from canarysplit import judge, version_for

def release(new: str, old: str, call, stages: tuple = (5, 25, 50, 100)) -> dict:
    try:
        for number in range(5):
            call(new, "smoke test", number)
    except Exception:
        return {"running": old, "stages": []}
    seen = {"old": {"n": 0, "errors": 0}, "new": {"n": 0, "errors": 0}}
    record = []
    for percent in stages:
        for number in range(4000):
            user = f"user-{number % 1000}"
            which = version_for(user, percent)
            seen[which]["n"] += 1
            try:
                good = call(new if which == "new" else old, user, number)
            except Exception:
                good = False
            seen[which]["errors"] += not good
        verdict = judge(seen["old"], seen["new"])
        record.append({"percent": percent, "new": dict(seen["new"]), "verdict": verdict})
        if verdict != "go on":
            return {"running": old, "stages": record}
    return {"running": new, "stages": record}
```
