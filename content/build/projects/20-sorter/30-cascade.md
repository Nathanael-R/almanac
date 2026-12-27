---
title: Sure? Then decide. Unsure? Ask the expensive one.
stage: The parts that do the work
file: cascade.py
gives: The quality of a large model for a fraction of its price
prod: This pattern is a [[cascade]], also called confidence routing, small-model-first, or human escalation. Monitor the cheap model's calibration over time so you notice right away if its confidence scores drift out of step with reality.
deep: cost-and-latency#Routing | distillation-and-preferences#A cascade in production | machine-learning#Calibration: can you believe the score?
---
In almost any real support queue, 80% of incoming messages are completely routine (*"reset my password"*, *"where is my invoice?"*), and only the tricky remainder genuinely needs a big, expensive model to untangle. Sending every single ticket to your frontier model works, yet it burns budget and latency on easy decisions that a tiny embedding classifier could nail in milliseconds.

A cascade puts the cheap classifier in front as a gatekeeper. Whenever its confidence meets your threshold, you accept its label on the spot and skip the big call; whenever it hesitates, you escalate to the stronger model. Moving that single confidence line trades money directly against accuracy. Just remember that escalated tickets pay for **both** calls.

```build
=== task
For each item: use `cheap(item)` → `(label, confidence)` if confidence reaches `line`, else `strong(item)`. Return the labels and the total cost, where the cheap one always runs.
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
