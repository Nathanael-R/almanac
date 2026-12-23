---
title: See which mistakes it makes
stage: The parts that do the work
file: confusion.py
gives: A table that shows who gets the wrong mail
prod: "What's the [[recall]] on billing?" is a normal question in a review. Being able to answer from this table, for each class, is a basic skill in any ML team.
deep: machine-learning#Choosing among metrics | maths-you-use#Conditional probability: why alarms disappoint
---
"80% correct" hides whether the bugs go to billing or the other way round. A [[confusion-matrix]] counts every combination of truth and guess.

From it come the two numbers people confuse all their lives. [[precision]]: of those I called *bug*, how many were? [[recall]]: of the real bugs, how many did I find?

```build
=== task
`confusion` counts pairs of (truth, guess). `precision_recall` returns both numbers for one label. If there is nothing to divide by, return 0.0.
=== starter
from collections import Counter

def confusion(truth: list[str], guess: list[str]) -> Counter:
    return Counter()

def precision_recall(table: Counter, label: str) -> tuple[float, float]:
    hit = table[(label, label)]
    return hit, hit
=== lines
hit = table :: The true positives, on the diagonal of the table. A `Counter` gives 0 for a pair that never happened, and does not crash.
return hit, hit :: Precision divides by everything you **called** this label, a column. Recall divides by everything that **is** this label, a row.
=== check
Counts pairs :: confusion(["a", "a", "b"], ["a", "b", "b"])[("a", "b")] == 1 :: `Counter(zip(truth, guess))`
Precision :: precision_recall(confusion(["a", "a", "b", "b"], ["a", "b", "a", "a"]), "a")[0] == 1/3
Recall :: precision_recall(confusion(["a", "a", "b", "b"], ["a", "b", "a", "a"]), "a")[1] == 0.5
Never guessed :: precision_recall(confusion(["a"], ["b"]), "a") == (0.0, 0.0)
=== hint
`called = sum(n for (t, g), n in table.items() if g == label)`, and the same with `t` for the real ones.
=== solution
from collections import Counter

def confusion(truth: list[str], guess: list[str]) -> Counter:
    return Counter(zip(truth, guess))

def precision_recall(table: Counter, label: str) -> tuple[float, float]:
    hit = table[(label, label)]
    called = sum(n for (t, g), n in table.items() if g == label)
    real = sum(n for (t, g), n in table.items() if t == label)
    return (hit / called if called else 0.0), (hit / real if real else 0.0)
```

```play Truth against guess
look :: Read one row at a time: where did the messages of this team end up?
pick k = 3:3, 1:1, 9:9 :: Neighbours that vote
===
from neighbours import classify
from confusion import confusion, precision_recall
from tickets import TRAIN, TEST, embed
import view
ex = [(embed(t), l) for t, l in TRAIN]
truth = [l for _, l in TEST]; guess = [classify(embed(t), ex, k)[0] for t, _ in TEST]
c = confusion(truth, guess); names = ["billing", "access", "bug", "none"]
view.table(["Truth ↓  Guess →"] + names[:3], [[t] + [c[(t, g)] for g in names[:3]] for t in names])
view.table(["Team", "Precision", "Recall"], [[l, *(f"{x:.0%}" for x in precision_recall(c, l))] for l in names[:3]])
view.say("The last row is the problem: messages that belong to nobody still get a team.")
```
