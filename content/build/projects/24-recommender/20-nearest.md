---
title: Rank articles by similarity
stage: The parts that do the work
file: nearest.py
gives: A ranked list for one reader
prod: With millions of items you can't compare against each one. An approximate index finds a few hundred likely ones, and a slower model puts them in order. Search does the same thing with a [[reranker]].
deep: vector-databases | embeddings#Cosine, dot product or distance?
---
You know where a reader stands on the map. To suggest something, compare that point with every article, sort by similarity, and take the first few. That is one line of real work and two details that everybody trips over.

## Detail 1: they have read it already

The article most similar to what you just read is the one you just read. So leave out what the reader knows, or the suggestions look broken.

## Detail 2: sorting in two directions

You want the highest score first. If two scores are equal, sort by id, so that the list is always the same. Otherwise a test may pass today and fail tomorrow. But one goes from high to low, and the other from a to z. The trick is to sort by the **negative** score:

```python
pairs = [("c", 0.5), ("a", 0.9), ("b", 0.9)]
print(sorted(pairs, key=lambda p: (-p[1], p[0])))
```

```output
[('a', 0.9), ('b', 0.9), ('c', 0.5)]
```

The key is a tuple. Python compares its first part, and if that is equal, the second.

## The score

With vectors of length 1, the dot product is the [[cosine-similarity]]: 1 for the same direction, 0 for nothing in common.

```python
from library import TITLES, VECTORS

def dot(a, b):
    return sum(x * y for x, y in zip(a, b))

for key in ["f1", "f2", "a1"]:
    print(round(dot(VECTORS["f1"], VECTORS[key]), 2), TITLES[key])
```

```output
1.0 Bread for beginners
0.99 Rice, five ways
0.13 Python in an afternoon
```

```predict
Q: You forget to leave out what the reader knows. What stands at the top of the list?
- A random article >> The list is sorted by similarity. There is nothing random in it.
+ Very likely something they have just read >> Their profile was made from exactly these articles, so those are the closest.
- The most popular article >> Popularity plays no role here yet.
```

```build
=== task
`nearest(profile, vectors, seen, k)` returns the best `k` pairs of `(id, score)`. Two things are wrong:

1. Leave out ids that are in `seen`.
2. Sort with the highest score first, and by id if the scores are equal.
=== starter
def nearest(profile: list[float], vectors: dict, seen, k: int = 5) -> list[tuple[str, float]]:
    scored = [(key, sum(a * b for a, b in zip(profile, v))) for key, v in vectors.items() if True]
    return sorted(scored, key=lambda p: p[1])[:k]
=== lines
if True :: The closest article to what you just read is what you just read.
key=lambda p: p[1] :: Lowest first: a list of everything this person cares about least.
=== check
Finds the same subject :: {i[0] for i, _ in nearest(VECTORS["f1"], VECTORS, ["f1"], 3)} == {"f"}
Never what they know :: "f1" not in dict(nearest(VECTORS["f1"], VECTORS, ["f1"], 24))
Best first :: (lambda s: s == sorted(s, reverse=True))([x for _, x in nearest(VECTORS["b1"], VECTORS, [], 9)])
Same scores, same order :: [i for i, _ in nearest([1, 0], {"z": [1, 0], "a": [1, 0]}, [], 2)] == ["a", "z"]
=== helpers
from library import VECTORS
=== hint
Build all pairs first, then sort, then cut.
=== solution
def nearest(profile: list[float], vectors: dict, seen, k: int = 5) -> list[tuple[str, float]]:
    scored = [(key, sum(a * b for a, b in zip(profile, v))) for key, v in vectors.items() if key not in seen]
    return sorted(scored, key=lambda p: (-p[1], p[0]))[:k]
```

## What you have now

A list of fitting articles for one reader. With 24 articles you can compare them all. With millions, you would use an index that finds the likely ones quickly, as you will build in **Vector database**.

Look at the list for somebody who likes bread, though. Every single suggestion is about cooking.
