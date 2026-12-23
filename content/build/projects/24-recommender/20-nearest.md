---
title: What is near, and not yet read
stage: The parts that do the work
file: nearest.py
gives: A ranked list for one reader
prod: With millions of items this step uses an approximate index and only collects candidates. A second, slower model then puts a few hundred in order. "Retrieve, then rank" is the same shape as search with a [[reranker]].
deep: vector-databases | embeddings#Cosine, dot product or distance?
---
Compare the reader's point with every article and take the closest. One rule is easy to forget and embarrassing to miss: never suggest what they have just read.

```build
=== task
Return the `k` best `(id, score)` pairs, highest score first, without the ids in `seen`. The score is the dot product, which equals the [[cosine-similarity]] here because all vectors have length 1. For equal scores, sort by id so that the list is always the same.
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
