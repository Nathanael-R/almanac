---
title: Drift: people ask about something new
stage: The parts that do the work
file: drift.py
gives: A warning when the world has changed, not your code
prod: Banks came up with the Population Stability Index (**PSI**) for credit scoring. Under `0.1` nothing much has changed, up to `0.2` keep an eye on it, and above that go and look. For free text, group it by topic or by [[embedding|embedding]] cluster first.
deep: observability#Drift | observability#Detecting drift in questions
---
Nobody has changed anything. No new code, no new prompt, the same model. And still the answers have been worse since Tuesday. What has happened?

Look at what people were asking about, before and after:

```python
from history import NEW, OLD

for topic in sorted(set(OLD) | set(NEW)):
    print(f"{topic:10} {OLD.get(topic, 0):4} -> {NEW.get(topic, 0):4}")
```

```output
account     100 ->   90
app crash     0 ->  230
billing     400 ->  210
delivery    300 ->  280
returns     200 ->  190
```

The app has crashed for many people, and now they ask about it. The assistant has never heard of it. Its knowledge says nothing about it, so it answers something vague. The world has moved, and your system has stayed where it was. This is called [[drift]].

No error log shows this. Every request was answered.

## Count in shares

Twice as many questions as last week is not drift, but simply more visitors. So compare **shares** of the whole, and not the numbers themselves.

And do not forget: look at the topics of **both** periods. If you only go through the old ones, you overlook "app crash", and that was the whole news. `set(a) | set(b)` contains everything that is in at least one of them.

## One number for "how different"

The PSI adds up the differences of all topics. Banks invented it. For each topic it is the change in the share, multiplied by a logarithm that shows how strong it is in proportion:

```python
import math

for name, old, new in [("same", 0.40, 0.40), ("a bit less", 0.40, 0.30), ("brand new", 0.001, 0.23)]:
    print(f"{name:10} {(new - old) * math.log(new / old):.3f}")
```

```output
same       0.000
a bit less 0.029
brand new  1.245
```

The new topic weighs by far the most. A share of 0 would be a problem, because one cannot divide by 0. So calculate with at least 0.001.

As a rule of thumb: below 0.1 nothing has happened, up to 0.2 keep an eye on it, and above that, have a look.

```predict
Q: The PSI is 0.9. What do you do next?
- Go back to the old version >> There is no new version. Nothing has been changed by you.
+ Look at which topic has changed the most, and whether the assistant knows anything about it >> The number only says **that** something has moved. `biggest_shift` tells you what. Here somebody would write an article about the crash.
- Train the model again >> Perhaps one day. An article is written in half an hour.
```

```build
=== task
1. `shares` fails for a topic that does not occur. It then has the share 0.001, which is also the smallest share.
2. `psi` looks only at the old topics. Use those from both periods.
3. `biggest_shift` returns the largest topic. It should be the one whose **share** has changed the most, whether up or down.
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

## What you have now

A warning that the world has changed, and not your code. In free text you first have to sort the questions into topics, by a small model or by [[embedding|embeddings]].

You now have several numbers that can be bad. For which of them do you get somebody out of bed?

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
