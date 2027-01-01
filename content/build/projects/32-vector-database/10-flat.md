---
title: Exact search: compare with everything
stage: The parts that do the work
file: flat.py
gives: Search that is always right, and fast enough more often than people think
prod: FAISS calls this `IndexFlat`, and in Postgres it's a [[full-scan]]. Keep it even after you add a faster index. It always finds the true nearest matches, so you can use it to check how many the fast one misses.
deep: vector-databases#Exact search first
---
You have 3,000 documents, each described by a vector, and a question that is a vector too. Which documents are closest? The simplest answer is to compare the question with every one of them. This is called **exact** or **flat** search, and you should begin with it for two reasons. It never misses anything, and for a few thousand vectors it takes only milliseconds.

## Score everything

```python
from points import QUERIES, VECTORS, dot

print(len(VECTORS), "vectors of", len(VECTORS[0]), "numbers")
scores = [dot(v, QUERIES[0]) for v in VECTORS]
print([round(s, 2) for s in scores[:5]])
print("best:", round(max(scores), 3), "at position", scores.index(max(scores)))
```

```output
3000 vectors of 12 numbers
[-0.34, -0.05, -0.23, 0.24, 0.3]
best: 0.876 at position 1578
```

All vectors here have length 1. So the dot product is the cosine similarity: 1 for the same direction, 0 for nothing in common. The way of comparing is called the **metric**, and real databases ask you to choose one. Take the one that the embedding model was made for.

## Do not sort everything

You want the best ten, not a complete ranking. Sorting 3,000 scores to keep ten is wasted work. `heapq.nlargest` goes through the list once and only ever remembers the best so far:

```python
import heapq

scored = [(0, 0.3), (1, 0.9), (2, 0.5), (3, 0.8)]
print(heapq.nlargest(2, scored, key=lambda pair: pair[1]))
print(sorted(scored, reverse=True)[:2])
```

```output
[(1, 0.9), (3, 0.8)]
[(3, 0.8), (2, 0.5)]
```

Look at the second line. Pairs are sorted by their **first** value, and that is the position here, not the score. The result looks sensible and is wrong. The `key` says what counts.

```predict
Q: Exact search takes 3 milliseconds for 3,000 vectors. About how long does it take for 3 million?
- 3 milliseconds, computers are fast >> Each vector has to be compared, so more vectors mean more work.
+ About 3 seconds >> A thousand times the vectors, a thousand times the work. For a search box that is too slow, and only then do you need an index.
- 50 hours >> The work grows in proportion, not with the square.
```

```build
=== task
`search_flat(vectors, query, k)` returns the best `k` as `(position, score)`, with the best first. It has two faults: it sorts by position, and it sorts everything.

Use `heapq.nlargest` with a `key` that looks at the score.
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

## What you have now

A search that is always right. Keep it, even when you have something faster. It is the only way to find out how much the faster one misses.

With millions of vectors it is too slow. How do you avoid looking at most of them?
