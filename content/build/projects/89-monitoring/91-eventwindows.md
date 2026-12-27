---
title: From a pile of log lines to one look at the last hour
stage: The working program
file: eventwindows.py
gives: Any stretch of time becomes a handful of numbers you can compare
prod: Prometheus, Datadog and Honeycomb do this for a living: take some events and a stretch of time, and work out the numbers. Expect some lines to be late or broken, because in real logs there always are.
deep: observability
---
Every answer leaves one line: when, which topic, how long it took, and whether it was good. A person marked it, or a judge model did, and mostly for a sample only. So many lines have **no verdict**, and they must not count as good.

A window with almost no events needs care too. One bad answer of two is not "50% bad". It is not enough to say anything.

```build
=== task
`parse_events(lines)` returns `(events, broken)`: skip and count lines that are not JSON or lack `at`, `topic` or `ms`. `window(events, start, end)` covers `start <= at < end` and returns `{"n", "judged", "bad", "p95", "topics"}`. `bad` is the share of bad ones among the **judged**, or `None` with fewer than `least` (20) judged. `p95` is `None` without events. `topics` counts.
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
