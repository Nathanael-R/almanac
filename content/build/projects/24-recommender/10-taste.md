---
title: A reader as a point on the map
stage: The parts that do the work
file: taste.py
gives: One vector for what somebody likes now
prod: One person can have several tastes. Someone might read about parenting, cooking and engineering, and the average of the three matches none of them. That's why big systems keep more than one vector per person.
deep: embeddings#What an embedding model does | embeddings#Other uses
---
Every article already has an [[embedding]], a point on a map of meaning. Put a reader on the same map: take the average of what they have read. Then "what might they like?" becomes "what is near them?"

What you read last year counts less than what you read today. So older articles get less weight.

```build
=== task
`history` holds article ids, **oldest first**. The newest has weight 1, and the weight halves every `half` articles back. Return the weighted sum of the vectors, scaled to length 1 with `unit`. Skip ids that no longer exist. Nothing usable: return `None`.
=== starter
from library import unit

def taste(history: list[str], vectors: dict, half: float = 3):
    known = [key for key in history if True]
    if not known:
        return None
    total = [0.0] * len(vectors[known[0]])
    for i, key in enumerate(known):
        age = i
        weight = 0.5 ** (age / half)
        total = [t + weight * x for t, x in zip(total, vectors[key])]
    return total
=== lines
age = i :: The weights run the wrong way. The first article somebody ever read now decides everything.
if True :: Articles get deleted. One old id, and this reader gets an error page for ever.
return total :: Not scaled to length 1. Busy readers get larger scores than new ones, and no fixed line works for both.
=== check
The newest counts most :: _dot(taste(["f1", "a1"], VECTORS), VECTORS["a1"]) > _dot(taste(["f1", "a1"], VECTORS), VECTORS["f1"])
Halves every three :: abs(taste(["x", "p", "p", "y"], {"x": [1, 0, 0], "p": [0, 0, 0], "y": [0, 1, 0]})[0] / taste(["x", "p", "p", "y"], {"x": [1, 0, 0], "p": [0, 0, 0], "y": [0, 1, 0]})[1] - .5) < 1e-9
Length one :: abs(sum(x * x for x in taste(["a1", "b1", "c1"], VECTORS)) - 1) < 1e-9
Deleted articles do no harm :: taste(["gone", "a1"], VECTORS) == taste(["a1"], VECTORS)
Nothing read yet :: taste([], VECTORS) is None
=== helpers
from library import VECTORS
def _dot(a, b): return sum(x * y for x, y in zip(a, b))
=== hint
The weight is `0.5 ** (age / half)`, with age 0 for the newest.
=== solution
from library import unit

def taste(history: list[str], vectors: dict, half: float = 3):
    known = [key for key in history if key in vectors]
    if not known:
        return None
    total = [0.0] * len(vectors[known[0]])
    for i, key in enumerate(known):
        age = len(known) - 1 - i
        weight = 0.5 ** (age / half)
        total = [t + weight * x for t, x in zip(total, vectors[key])]
    return unit(total)
```

```play Somebody changes their mind
look :: Four Python articles, then one about bread. How fast should the list follow?
pick half = 1:Forgets fast, 3:Normal, 50:Never forgets :: The system
===
import view
from library import VECTORS, TOPICS
from taste import taste
v = taste(["a1", "a2", "a3", "a4", "f1"], VECTORS, half)
view.bars([(t, x, f"{x:.2f}") for t, x in zip(TOPICS, v)], "What the system thinks they like")
```
