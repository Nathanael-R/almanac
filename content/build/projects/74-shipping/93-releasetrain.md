---
title: A release that takes itself back
stage: Out to the users
file: releasetrain.py
gives: 5%, 25%, 50%, 100%, or back to zero, without a meeting
prod: Teams that release small changes many times a day tend to have fewer outages than teams that do one big release a month. When something breaks, there's less to look through.
deep: deployment#Rolling back, really | incidents
---
A release now goes through several stops, like a train. At each one, it can turn back:

1. **Smoke test**: does the new version answer at all? If not, no user ever sees it. The name comes from electronics: switch it on, and see if smoke comes out ([[smoke-test]]).
2. **5%** of the users. The judge looks at the numbers.
3. **25%, 50%, 100%**, with the judge at each stage.

## Going back must be boring

A [[rollback]] is the most important ability of all. It is easy here because the old version **is still running**. You only send the users back to it. Nothing has to be built, and nobody has to discuss anything.

```predict
Q: At 5%, the new version clearly has more errors. A colleague says: "I know what it is, I will fix it in ten minutes." What do you do?
- Wait ten minutes >> People keep getting errors, and quick repairs under stress are often the second mistake.
+ Go back now, then repair >> Going back takes seconds. The repair comes as a new release and passes all the gates again.
- Go to 25%, to get better numbers >> You know enough. More people would suffer for a number.
```

## See the difference

Look at three versions. 1.5 is good, 1.6 has a mistake, and 1.7 does not even start:

```python
from releasetrain import release
from world import traffic

for version in ["1.5", "1.6", "1.7"]:
    result = release(version, "1.4", traffic)
    print(version, "->", [f"{s['percent']}% {s['verdict']}" for s in result["stages"]], "| running:", result["running"])
```

```output
1.5 -> ['5% go on', '25% go on', '50% go on', '100% go on'] | running: 1.5
1.6 -> ['5% roll back'] | running: 1.4
1.7 -> [] | running: 1.4
```

1.6 was stopped at 5%. And how many people noticed it?

```python
from releasetrain import release
from world import traffic

seen = release("1.6", "1.4", traffic)["stages"][0]["new"]
print(seen["errors"], "errors in", seen["n"], "requests, out of 4000")
```

```output
9 errors in 160 requests, out of 4000
```

Without stages, 6% of all requests would have failed, until somebody noticed.

## Everything except yes is a no

The judge knows three answers: "go on", "wait" and "roll back". If after 4,000 requests the answer is still "wait", something is strange. So only a clear "go on" leads further.

```build
=== task
Two mistakes are in `release`:

1. In the smoke test, only `KeyError` is caught. A version that does not start can raise any error.
2. The verdict of the judge has no effect. Everything except `"go on"` ends the release, and the old version keeps running.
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

## What you have now

A release without a meeting and without fear. Teams that work like this release small changes many times a day, and have fewer outages than those who do it once a month. If something goes wrong, there is little to search through.

What is still missing is the way to use it.
