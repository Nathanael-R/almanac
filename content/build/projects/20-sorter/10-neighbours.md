---
title: Ask the neighbours
stage: The parts that do the work
file: neighbours.py
gives: A working classifier from twelve examples and no training
prod: Called [[knn]]. Adding a new category means adding a few examples, not training. That is why teams often start here.
deep: machine-learning#A classifier on embeddings | embeddings#What an embedding model does | machine-learning#When classic ML beats an LLM
---
An [[embedding]] places texts with similar meaning close together. So to label a new message, look at the labelled messages nearest to it, and let them vote.

```build
=== task
Take the `k` most similar examples. The label with the highest **sum of similarities** wins. Return it with its confidence: its share of the sum, times the best similarity among its votes.
=== starter
from collections import defaultdict

def classify(vector: list[float], examples: list[tuple[list[float], str]], k: int = 3) -> tuple[str, float]:
    scored = [(sum(a * b for a, b in zip(vector, v)), label) for v, label in examples]
    best = max(scored)
    return best[1], best[0]
=== lines
sum(a * b :: The dot product. These vectors have length 1, so it is the same as [[cosine-similarity]].
best = max(scored) :: One neighbour decides alone. One wrongly labelled example then misleads every message near it. Three or five votes are steadier.
return best[1] :: The share says how united the voters are. Multiplying by the best similarity says how near they are. Without that, something completely off-topic gets three weak votes and full confidence.
=== check
Majority beats one stray :: classify([1, 0], [([1, 0], "x"), ([0.9, 0.1], "y"), ([0.9, 0.2], "y")])[0] == "y"
Only k may vote :: classify([1, 0], [([1, 0], "x")] + [([0.1, 1], "y")] * 9, k=1)[0] == "x"
Sure when near and united :: classify([1, 0], [([1, 0], "x")] * 3)[1] > 0.99
Unsure when far :: classify([1, 0], [([0.1, 0.9], "x")] * 3)[1] < 0.2
=== hint
`nearest = sorted(scored, reverse=True)[:k]`, add up similarities per label in a `defaultdict(float)`, take the largest. Guard against a total of 0.
=== solution
from collections import defaultdict

def classify(vector: list[float], examples: list[tuple[list[float], str]], k: int = 3) -> tuple[str, float]:
    scored = [(sum(a * b for a, b in zip(vector, v)), label) for v, label in examples]
    nearest = sorted(scored, reverse=True)[:k]
    votes = defaultdict(float)
    for score, label in nearest:
        votes[label] += score
    winner = max(votes, key=votes.get)
    total = sum(votes.values())
    if total <= 0:
        return winner, 0.0
    return winner, votes[winner] / total * max(s for s, l in nearest if l == winner)
```
