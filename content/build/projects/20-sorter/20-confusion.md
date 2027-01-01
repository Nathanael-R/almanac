---
title: Confusion matrix, precision and recall
stage: The parts that do the work
file: confusion.py
gives: A table that shows who gets the wrong mail
prod: Someone in a review will ask, "What's the [[recall]] on billing?" You can read the answer for any category straight from this table.
deep: machine-learning#Choosing among metrics | maths-you-use#Conditional probability: why alarms disappoint
---
Suppose your classifier is right 80% of the time. Is that good? It depends on the other 20%. If bug reports land in billing, a serious fault may wait for a day. If billing questions land with the bug team, it is only annoying. One number cannot show the difference.

## Count every combination

For each message you know two things: the **truth** and the **guess**. Count each pair of them, and you get a [[confusion-matrix]]:

| Truth | guessed bug | guessed billing |
|---|---|---|
| **bug** | 6 | 4 |
| **billing** | 1 | 9 |

Read along a row: of the 10 real bugs, 6 arrived at the right team and 4 went to billing. The correct ones are on the diagonal.

In Python, `zip` pairs up two lists, and a `Counter` counts the pairs. A pair that never occurred counts as 0:

```python
from collections import Counter

truth = ["bug", "bug", "billing"]
guess = ["bug", "billing", "billing"]
table = Counter(zip(truth, guess))
print(table[("bug", "billing")], table[("billing", "bug")])
```

```output
1 0
```

## Two questions about one team

**Precision:** of the messages you **called** bug, how many really were bugs? That is the column: 6 of 7. The bug team cares about this, because it says how much wrong mail they get.

**Recall:** of the messages that really **are** bugs, how many did you find? That is the row: 6 of 10. The customers care about this.

```python
hit = 6
called = 6 + 1
real = 6 + 4
print(f"precision {hit / called:.0%}, recall {hit / real:.0%}")
```

```output
precision 86%, recall 60%
```

To remember them: *precision* asks "can I trust it when it says bug?", and *recall* asks "does it miss any?" ([[precision]], [[recall]])

```predict
Q: A classifier says "bug" for every single message. What are its precision and recall for bug?
- Both are perfect >> It finds all bugs, but most of what it calls a bug is something else.
+ Recall is perfect, precision is poor >> It misses none, because it calls everything a bug. That is why you always need both numbers.
- Recall is poor, precision is perfect >> The other way round. A very careful classifier that rarely says "bug" would look like that.
```

```build
=== task
1. `confusion(truth, guess)` returns a `Counter` of the pairs `(truth, guess)`.
2. `precision_recall(table, label)` returns both numbers for one label. Divide the hits by everything that was **called** this label, and by everything that **is** this label.
3. If there is nothing to divide by, return 0.0 for that number.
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

## What you have now

A table that shows exactly where the messages go wrong, and two numbers for each team. If somebody asks "what is the recall on billing?", you can read it off.

Try the experiment below, and look at the rows with mistakes. Many of them were decided with low confidence. That is useful: if the classifier knows when it is unsure, someone else can decide those cases.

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
