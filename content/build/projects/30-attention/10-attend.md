---
title: Look something up, softly
stage: The parts that do the work
file: attend.py
gives: A lookup that blends answers instead of picking one
prod: You'll see this written as `softmax(QKᵀ/√d)V`. Searching with embeddings is nearly the same calculation, except that it picks the top results where attention blends them all.
deep: transformers#The problem attention solves | maths-you-use#Softmax: scores into probabilities
---
**What is [[attention]]?** A way for each word to fetch information from the other words. In "the animal did not cross because **it** was tired", *it* has to find *animal*.

A Python dictionary needs the exact key. Attention compares a **query** (what am I looking for?) with every **key** (what do I offer?) and returns a mix of the **values**, mostly from the best matches.

```build
=== task
Score each key by its dot product with the query, divided by the square root of the vector length. Turn the scores into weights with softmax. Return the weighted sum of the values.
=== starter
import math

def soft_weights(scores: list[float]) -> list[float]:
    top = max(scores)
    powers = [math.exp(s - top) for s in scores]
    return [p / sum(powers) for p in powers]

def attend(query: list[float], keys: list[list[float]], values: list[list[float]]) -> list[float]:
    scores = [sum(q * k for q, k in zip(query, key)) for key in keys]
    return values[scores.index(max(scores))]
=== lines
sum(q * k :: Long vectors give large sums, and softmax of large numbers puts everything on one word. Then nothing can be learned. Dividing by `math.sqrt(len(query))` keeps the scores calm. That is the "scaled" in **scaled dot-product attention**.
return values[scores.index( :: A hard pick. It works, but has no slope, so training cannot improve it. The blend does: each weight can move a little.
=== check
Equal keys, equal mix :: attend([1.0], [[1.0], [1.0]], [[0.0], [10.0]]) == [5.0]
Mostly the best match :: attend([10.0, 0.0], [[10.0, 0.0], [0.0, 10.0]], [[1.0], [0.0]])[0] > 0.99
Scores are scaled :: abs(attend([1.0] * 4, [[1.0] * 4, [0.0] * 4], [[1.0], [0.0]])[0] - 0.8808) < 1e-3 :: Divide by √4 = 2 before the softmax.
Mixes whole vectors :: attend([1.0], [[1.0], [1.0]], [[0.0, 2.0], [4.0, 2.0]]) == [2.0, 2.0]
=== hint
`w = soft_weights([... / math.sqrt(len(query)) for key in keys])`, then for every position `i`: `sum(w[j] * values[j][i] for j in range(len(values)))`.
=== solution
import math

def soft_weights(scores: list[float]) -> list[float]:
    top = max(scores)
    powers = [math.exp(s - top) for s in scores]
    return [p / sum(powers) for p in powers]

def attend(query: list[float], keys: list[list[float]], values: list[list[float]]) -> list[float]:
    scale = math.sqrt(len(query))
    w = soft_weights([sum(q * k for q, k in zip(query, key)) / scale for key in keys])
    return [sum(w[j] * values[j][i] for j in range(len(values))) for i in range(len(values[0]))]
```
