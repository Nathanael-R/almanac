---
title: User profile: describe a reader with a vector
stage: The parts that do the work
file: taste.py
gives: One vector for what somebody likes now
prod: One person can have several tastes. Someone might read about parenting, cooking and engineering, and the average of the three matches none of them. That's why big systems keep more than one vector per person.
deep: embeddings#What an embedding model does | embeddings#Other uses
---
The magazine wants to suggest articles that a reader will like. But what does this reader like? They have never told you. You only know which articles they have opened.

Each article has an [[embedding]]. Here, that is six numbers, one for each subject:

```python
from library import TITLES, TOPICS, VECTORS

print(TOPICS)
for key in ["a1", "f1", "f3"]:
    print([round(x, 1) for x in VECTORS[key]], TITLES[key])
```

```output
['python', 'models', 'search', 'servers', 'design', 'cooking']
[1.0, 0.1, 0.0, 0.1, 0.0, 0.0] Python in an afternoon
[0.1, 0.0, 0.1, 0.1, 0.1, 1.0] Bread for beginners
[0.0, 0.1, 0.1, 0.1, 0.5, 0.9] Knives and care
```

The idea of this lesson: describe the **reader** with the same six numbers, by averaging the articles they have read. Then reader and articles are points on the same map, and "what might they like?" becomes "what is near them?".

## Newer counts more

People change. What you read today says more about you than what you read last year. So each article gets a **weight**, a factor for how much it counts. The newest has weight 1, and every few articles back, the weight is halved:

```python
half = 3
for age in range(7):
    print(age, round(0.5 ** (age / half), 2))
```

```output
0 1.0
1 0.79
2 0.63
3 0.5
4 0.4
5 0.31
6 0.25
```

An age of 3 gives 0.5, and an age of 6 gives 0.25. The number 3 is called the **half-life**.

## Bring it to length 1

A sum over forty articles is much longer than a sum over two. To make readers comparable, scale the result to length 1. The function `unit` in `library.py` does that:

```python
from library import unit

print(unit([3.0, 4.0]))
print(unit([30.0, 40.0]))
```

```output
[0.6, 0.8]
[0.6, 0.8]
```

Same direction, same result.

```predict
Q: Somebody read four articles about Python and then one about bread. The half-life is 3. What will the profile say?
- Only bread, it is the newest >> The newest counts most, but the four others still have weight.
- Only Python, four against one >> The older ones count less and less.
+ Both, with bread higher than one in five >> The newest has weight 1, and the others have less and less. The profile moves without forgetting everything.
```

```build
=== task
`taste(history, vectors, half)` gets article ids with the **oldest first**. Three lines are wrong:

1. Skip ids that are not in `vectors`. Articles do get deleted.
2. Give the newest article age 0. At the moment the oldest has it.
3. Return the sum scaled to length 1 with `unit`.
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

## What you have now

Every reader is a point on the map, and it moves with their interests. One limit to remember: somebody who loves both cooking and servers ends up in the middle, where neither is. Large systems therefore store several points for each person.

Next, you look at what lies close to that point.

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
