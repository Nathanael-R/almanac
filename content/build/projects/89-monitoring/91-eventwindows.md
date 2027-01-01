---
title: From log lines to one look at an hour
stage: The working program
file: eventwindows.py
gives: Any stretch of time becomes a handful of numbers you can compare
prod: Prometheus, Datadog and Honeycomb do this for a living: take some events and a stretch of time, and work out the numbers. Expect some lines to be late or broken, because in real logs there always are.
deep: observability
---
Every answer leaves one line in the log: when, which topic, how long, and whether it was good. A day has thousands of them. To be able to say something about the last hour, you take a **window** out of it and work out a few numbers.

## The log is not tidy

Lines are cut off, because a server crashed. Fields are missing, because somebody used an old version. If your program fails because of that, it is blind just when you need it. So skip broken lines, but **count** them:

```python
import json

broken = 0
for line in ['{"at": 1, "topic": "billing", "ms": 420}', "oops", '{"at": 2}', "[]"]:
    try:
        e = json.loads(line)
        e["at"], e["topic"], e["ms"]
        print("fine:", e)
    except (ValueError, KeyError, TypeError) as error:
        broken += 1
        print("broken:", type(error).__name__)
print(broken, "broken")
```

```output
fine: {'at': 1, 'topic': 'billing', 'ms': 420}
broken: JSONDecodeError
broken: KeyError
broken: TypeError
3 broken
```

Three lines, and three different kinds of errors. If this number suddenly rises, that is a message too.

## Not looked at is not good

Only a sample of the answers is checked, by a person or by a model. All the others have no verdict:

```python
events = [{"good": True}] * 30 + [{"good": False}] * 10 + [{}] * 60
hopeful = [e.get("good") is not False for e in events]
judged = [e["good"] for e in events if e.get("good") is not None]
print("counting the unchecked as good:", round(1 - sum(hopeful) / len(hopeful), 2))
print("only the checked ones:         ", 1 - sum(judged) / len(judged))
```

```output
counting the unchecked as good: 0.1
only the checked ones:          0.25
```

With the first calculation, the service gets better the less you check. The easiest way to a perfect number would be not to look at all.

```predict
Q: At three in the morning there were two answers, and one of them was bad. What should your window report?
- 50% bad, since this is correct >> Mathematically, yes. But would you wake somebody for it?
+ Nothing, since two answers are too few >> Demand at least 20 that were checked. Below that, the honest answer is "I do not know", in Python `None`.
- 0% bad, to be on the safe side >> On whose safe side?
```

```build
=== task
In `window`, two numbers are too confident:

1. `judged` counts everything that nobody has checked as good. Take only events with a verdict.
2. `bad` is calculated from a single answer. Demand at least `least` with a verdict, otherwise it is `None`.
=== starter
import json
from collections import Counter
from tail import percentile

def parse_events(lines) -> tuple[list[dict], int]:
    events, broken = [], 0
    for line in lines:
        try:
            e = json.loads(line)
            e["at"], e["topic"], e["ms"]
        except (ValueError, KeyError, TypeError):
            broken += 1
        else:
            events.append(e)
    return events, broken

def window(events: list[dict], start: float, end: float, least: int = 20) -> dict:
    inside = [e for e in events if start <= e["at"] < end]
    judged = [e.get("good") is not False for e in inside]
    return {
        "n": len(inside),
        "judged": len(judged),
        "bad": 1 - sum(judged) / len(judged) if judged else None,
        "p95": percentile([e["ms"] for e in inside], 95) if inside else None,
        "topics": dict(Counter(e["topic"] for e in inside)),
    }
=== lines
judged = [e.get("good") is not False for e in inside] :: Everything nobody looked at counts as good. The rate looks fine because you stopped checking.
if judged else None :: One bad answer at three in the morning is now "100% bad", and somebody is woken for it.
=== check
Broken lines are counted, not fatal :: parse_events(['{"at": 1, "topic": "a", "ms": 5}', "oops", '{"at": 2}', "[]"])[1] == 3
The end belongs to the next window :: window(_e([1, 2, 3]), 1, 3)["n"] == 2
Only judged answers count :: window(_e(range(100), judged=40, bad=10), 0, 100)["bad"] == 0.25
Too few to say :: window(_e(range(100), judged=5, bad=5), 0, 100)["bad"] is None
The slow tail :: window(_e(range(100)), 0, 100)["p95"] == 94
Counts topics :: window(_e([1, 2, 3]), 0, 9)["topics"] == {"billing": 3}
Empty is no error :: window([], 0, 9)["p95"] is None
=== helpers
def _e(ats, judged=0, bad=0): return [{"at": a, "topic": "billing", "ms": i, "good": (i >= bad) if i < judged else None} for i, a in enumerate(ats)]
=== hint
`dict(Counter(e["topic"] for e in inside))` counts the topics.
=== solution
import json
from collections import Counter
from tail import percentile

def parse_events(lines) -> tuple[list[dict], int]:
    events, broken = [], 0
    for line in lines:
        try:
            e = json.loads(line)
            e["at"], e["topic"], e["ms"]
        except (ValueError, KeyError, TypeError):
            broken += 1
        else:
            events.append(e)
    return events, broken

def window(events: list[dict], start: float, end: float, least: int = 20) -> dict:
    inside = [e for e in events if start <= e["at"] < end]
    judged = [e["good"] for e in inside if e.get("good") is not None]
    return {
        "n": len(inside),
        "judged": len(judged),
        "bad": 1 - sum(judged) / len(judged) if len(judged) >= least else None,
        "p95": percentile([e["ms"] for e in inside], 95) if inside else None,
        "topics": dict(Counter(e["topic"] for e in inside)),
    }
```

## What you have now

Any stretch of time becomes a handful of comparable numbers. The large tools do the same, with a million lines per second.

Somebody has to look at these numbers. Every five minutes, for ever.
