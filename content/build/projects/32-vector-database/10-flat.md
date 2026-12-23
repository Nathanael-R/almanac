---
title: Compare with everything
stage: The parts that do the work
file: flat.py
gives: Search that is always right, and good enough more often than people think
prod: FAISS calls it `IndexFlat`, Postgres a [[full-scan]]. It is also the yardstick: without exact results you cannot say how good a fast index is.
deep: vector-databases#Exact search first
---
**What is a [[vector-database]]?** A place to keep [[embedding|embeddings]] with their data, and to find the nearest ones to a given vector. The simplest version compares with all of them.

```build
=== task
Return the `k` best as `(position, score)`, best first. Do not sort everything to get ten results.
=== starter
from points import dot

def search_flat(vectors: list[list[float]], query: list[float], k: int) -> list[tuple[int, float]]:
    scored = [(i, dot(v, query)) for i, v in enumerate(vectors)]
    return sorted(scored)[:k]
=== lines
dot(v, query) :: All vectors here have length 1, so the dot product *is* the cosine similarity. Databases ask you to choose a **metric**. Choose the one the embedding model was made for.
sorted(scored)[:k] :: Two problems. It sorts by position, not by score. And sorting a million items to keep ten is waste: `heapq.nlargest(k, items, key=...)` walks through once and remembers only the best ten.
=== check
Best first :: [i for i, _ in search_flat([[1, 0], [0, 1], [0.8, 0.6]], [1, 0], 2)] == [0, 2]
Returns the scores :: search_flat([[1, 0]], [1, 0], 1) == [(0, 1)]
Fewer than k is fine :: len(search_flat([[1, 0]], [1, 0], 5)) == 1
=== hint
`heapq.nlargest(k, scored, key=lambda x: x[1])`
=== solution
import heapq
from points import dot

def search_flat(vectors: list[list[float]], query: list[float], k: int) -> list[tuple[int, float]]:
    scored = ((i, dot(v, query)) for i, v in enumerate(vectors))
    return heapq.nlargest(k, scored, key=lambda x: x[1])
```
