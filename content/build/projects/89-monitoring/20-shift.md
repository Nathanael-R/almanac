---
title: They ask about something new
stage: The parts that do the work
file: drift.py
gives: A warning when the world has changed, not your code
prod: Borrowed from credit-risk modeling in banking, the Population Stability Index (**PSI**) gives a quick rule of thumb: under `0.1` is steady, `0.1` to `0.2` merits watching, and above `0.2` calls for investigation. On free-text AI products, compute PSI over topic labels or clusters of [[embedding|embeddings]].
deep: observability#Drift | observability#Detecting drift in questions
---
Sometimes your AI service degrades on a Tuesday morning even though nobody shipped a line of code, changed a prompt, or swapped a model. Instead, the outside world moved: a buggy mobile update ships, thousands of users flood support asking about `"app crash"`, and your knowledge base has zero articles on it. That shift in incoming questions is [[drift]].

Because every request still returns `200 OK`, error logs stay green while users get unhelpful answers. Comparing the topic mix of today's traffic against your baseline using PSI (covering the *union* of old and new topics so brand-new surges or vanished categories never get missed), and surfacing `biggest_shift` tells you immediately what changed.

```build
=== task
For each topic in either period take its share, old and new. PSI is the sum of `(new - old) * ln(new / old)`. A topic missing on one side counts with a share of 0.001. `biggest_shift` returns the topic whose share changed most.
=== starter
import math

def shares(counts: dict[str, int], topics) -> dict[str, float]:
    total = sum(counts.values())
    return {t: counts[t] / total for t in topics}

def psi(old: dict[str, int], new: dict[str, int]) -> float:
    a, b = shares(old, old), shares(new, old)
    return sum((b[t] - a[t]) * math.log(b[t] / a[t]) for t in old)

def biggest_shift(old: dict[str, int], new: dict[str, int]) -> str:
    return max(new, key=new.get)
=== lines
{t: counts[t] / total for t in topics} :: `counts[t]` fails for a topic that is missing. `max(counts.get(t, 0) / total, 0.001)` also prevents dividing by zero and the logarithm of zero.
shares(new, old) :: Looks only at topics that existed before. But the **new** topic is the news! Use the topics of both: `set(old) | set(new)`.
max(new, key=new.get) :: The largest topic, not the one that changed most.
=== check
No change, no drift :: psi(OLD, OLD) == 0
Twice as many people is no drift :: abs(psi(OLD, {k: v * 2 for k, v in OLD.items()})) < 1e-9
Sees the new topic :: psi(OLD, NEW) > 0.5 and biggest_shift(OLD, NEW) == "app crash"
A vanished topic counts too :: psi(OLD, {"billing": 400, "delivery": 300, "returns": 200}) > 0.2
=== helpers
from history import OLD, NEW
=== hint
`topics = sorted(set(old) | set(new))`, and both shares over these.
=== solution
import math

def shares(counts: dict[str, int], topics) -> dict[str, float]:
    total = sum(counts.values())
    return {t: max(counts.get(t, 0) / total, 0.001) for t in topics}

def psi(old: dict[str, int], new: dict[str, int]) -> float:
    topics = sorted(set(old) | set(new))
    a, b = shares(old, topics), shares(new, topics)
    return sum((b[t] - a[t]) * math.log(b[t] / a[t]) for t in topics)

def biggest_shift(old: dict[str, int], new: dict[str, int]) -> str:
    topics = sorted(set(old) | set(new))
    a, b = shares(old, topics), shares(new, topics)
    return max(topics, key=lambda t: abs(b[t] - a[t]))
```

```play Something new comes up
look :: Everything is still “working”. What does this number see that an error log does not?
pick day = usual:A usual day, crash:The new app crashes, promo:A billing mistake :: Today
===
crash, billing = {"usual": (0, 400), "crash": (400, 400), "promo": (0, 800)}[day]
from drift import psi, biggest_shift
from history import OLD
import view
new = {**OLD, "billing": billing}
if crash: new["app crash"] = crash
v = psi(OLD, new); total = sum(new.values())
view.bars([(t, n / total, f"{n / total:.0%} (was {OLD.get(t, 0) / 10:.0f}%)") for t, n in new.items()], "Today's questions", top=1)
view.say(f"PSI {v:.2f}. " + ("Calm." if v < .1 else "Watch it." if v < .2 else f"Look into it, starting with “{biggest_shift(OLD, new)}”."), "good" if v < .1 else "bad" if v >= .2 else "")
```
