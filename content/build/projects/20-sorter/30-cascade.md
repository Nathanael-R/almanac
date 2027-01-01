---
title: A cascade: the cheap model first, the expensive one when unsure
stage: The parts that do the work
file: cascade.py
gives: The quality of a large model for a fraction of its price
prod: This is a [[cascade]]. You'll also hear confidence routing, or small-model-first. It relies on the cheap model knowing when it's unsure, so check now and then that its confidence scores still match how often it's right.
deep: cost-and-latency#Routing | distillation-and-preferences#A cascade in production | machine-learning#Calibration: can you believe the score?
---
Most support messages are easy: "reset my password", "where is my invoice?". A few are hard. A large language model would sort all of them well, but it is slow and costs money for each message. Your small classifier is nearly free, and it is good at the easy ones.

So use both. The small one looks at every message. If it is sure, its answer counts. If not, the message goes on to the large one. This is called a [[cascade]].

## What does it cost?

One detail is easily forgotten: the small model **always** runs. A message that is passed on costs both.

```python
cheap, strong = 1, 100
messages = 1000
for unsure in [0.1, 0.5, 1.0]:
    print(f"{unsure:.0%} passed on: {messages * cheap + messages * unsure * strong:,.0f}")
print(f"only the large model: {messages * strong:,}")
```

```output
10% passed on: 11,000
50% passed on: 51,000
100% passed on: 101,000
only the large model: 100,000
```

(`:,` puts commas into large numbers.) If only 10% are passed on, you pay about a tenth. If the small model is unsure about everything, the cascade costs more than using the large model alone.

## Functions as parameters

Your function will receive both models as parameters. `cheap(item)` returns two values, a label and a confidence. You can unpack them in one line:

```python
def cheap(item):
    return ("billing", 0.9) if "invoice" in item else ("bug", 0.3)

for item in ["my invoice", "strange noise"]:
    label, confidence = cheap(item)
    print(item, "->", label if confidence >= 0.6 else "ask the large model")
```

```output
my invoice -> billing
strange noise -> ask the large model
```

```predict
Q: A cascade only works well if one thing is true of the small model. Which one?
- It is right most of the time >> That helps, but it is not enough. It may be wrong with great confidence.
+ It is unsure when it is wrong >> Its confidence decides who answers. Mistakes made with high confidence are never passed on.
- It is based on the same technology as the large one >> The two do not need to have anything in common.
```

```build
=== task
`cascade(items, cheap, strong, line, cheap_cost, strong_cost)` returns the labels and the total cost. At the moment everything goes to the large model.

1. For each item, call `cheap` and add its cost.
2. If the confidence is **below** `line`, call `strong(item)`, use its label, and add its cost as well.
3. A confidence exactly on the line counts as sure.
=== starter
def cascade(items, cheap, strong, line: float, cheap_cost: float, strong_cost: float) -> tuple[list[str], float]:
    labels = [strong(i) for i in items]
    return labels, strong_cost * len(items)
=== lines
labels = [strong(i) :: Everything goes to the large model. It works, it is slow, and the invoice arrives at the end of the month.
return labels :: Uncertain items cost **both** calls. If the cheap model is unsure about most items, a cascade is more expensive than using the large model directly.
=== check
Easy ones stay cheap :: cascade([1, 2], lambda i: ("a", 0.9), _never, 0.5, 1, 100) == (["a", "a"], 2)
Hard ones go up :: cascade([1], lambda i: ("a", 0.2), lambda i: "b", 0.5, 1, 100) == (["b"], 101)
Exactly on the line counts as sure :: cascade([1], lambda i: ("a", 0.5), _never, 0.5, 1, 100)[0] == ["a"]
=== helpers
def _never(i): raise AssertionError("asked the expensive model for nothing")
=== hint
A plain loop. Add `cheap_cost` every time, and `strong_cost` only when you call `strong`.
=== solution
def cascade(items, cheap, strong, line: float, cheap_cost: float, strong_cost: float) -> tuple[list[str], float]:
    labels, cost = [], 0.0
    for item in items:
        label, confidence = cheap(item)
        cost += cheap_cost
        if confidence < line:
            label = strong(item)
            cost += strong_cost
        labels.append(label)
    return labels, cost
```

## What you have now

Easy messages are sorted in milliseconds, and the hard ones still get the attention they need. The same idea appears under the names "model routing" and "confidence routing".

All of it depends on one number, the `line`. So far somebody has simply chosen it. How should you choose it?

```play Money against mistakes
look :: Sweep from left to right. Where do you stop paying for nothing?
range line = 0 1 0.05 0.3 :: Confidence needed to skip the large model
===
from neighbours import classify
from cascade import cascade
from tickets import TRAIN, TEST, embed
import view
ex = [(embed(t), l) for t, l in TRAIN]; truth = dict(TEST)
labels, cost = cascade([t for t, _ in TEST], lambda t: classify(embed(t), ex), truth.get, line, 0.02, 1.0)
ok = sum(a == truth[t] for a, (t, _) in zip(labels, TEST))
view.figures([("Correct", f"{ok} of {len(TEST)}", "good" if ok == len(TEST) else "bad"), ("Cost, large model only = 10", f"{cost:.1f}")])
view.table(["Message", "Sent to"], [(t, l) for (t, _), l in zip(TEST, labels)])
view.say("The large model is assumed to be always right here. A real one is not.")
```

```work Ravi, platform
"Why not just use the big model for everything? It's 0.3 cents a call."
- "You're right, simpler is better." >> At a hundred messages a day, yes. Say the number out loud before you decide.
+ "At 200,000 a day that is 600 dollars daily. Below a few thousand I would agree with you." >> Volume decides. For low volume the simple solution wins, and you save an engineer's week.
- "Small models are always better." >> They need labelled data and somebody to look after them. Not free either.
```
