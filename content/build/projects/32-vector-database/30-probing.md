---
title: Approximate search and recall
stage: The parts that do the work
file: probing.py
gives: Search ten times faster, and a number for what it misses
prod: In pgvector you'd write `SET ivfflat.probes = 10`, and in FAISS it's `nprobe`. HNSW has `ef_search`, which does a similar job. The defaults are set for speed, so your search may be missing good results without you noticing.
deep: vector-databases#Approximate search | retrieval-evaluation
---
You have groups. For a question, find the groups whose centres are nearest, and search only there. If you open 4 of 40 groups, you compare about a tenth of the vectors.

There is a catch. The best match may lie just across the border, in a group that you did not open. The search then returns something good, but not the best. That is why it is called **approximate** nearest neighbour search, or [[ann]].

## How many groups should you open?

This number is called `probes`. More probes find more and take longer. To pick the nearest groups, sort the group numbers by how well their centres fit:

```python
from points import dot

centres = [[1.0, 0.0], [0.0, 1.0], [0.6, 0.8]]
query = [0.1, 0.9]
print(sorted(range(3), key=lambda c: -dot(centres[c], query))[:2])
```

```output
[1, 2]
```

The minus sign puts the highest first.

## Two kinds of positions

Now comes a mistake that nearly everybody makes once. You collect the vectors of the open groups in a shorter list and search that. The results are positions in the **short** list:

```python
inside = [7, 12, 40]
print("found at position 1 of the short list")
print("that is vector number", inside[1])
```

```output
found at position 1 of the short list
that is vector number 12
```

If you forget to translate, you return document 1 instead of document 12. No error appears. The user simply gets a document that does not fit.

## Measure what you miss

Take the ten true results from the exact search, and see how many of them the fast search has found. This share is the [[recall]]:

```python
true, found = [3, 8, 15, 16], [8, 3, 99, 15]
print(set(found) & set(true), len(set(found) & set(true)) / len(true))
```

```output
{8, 3, 15} 0.75
```

```predict
Q: You open **all** groups. What are the recall and the speed?
+ Recall 1.0, and no faster than exact search >> Every vector is compared, so nothing can be missed, and nothing is saved either.
- Recall 0.5, and twice as fast >> That could happen with a few groups, not with all of them.
- Recall 1.0, and ten times faster >> The speed comes only from leaving something out.
```

```build
=== task
1. In `search_index`, open the `probes` **nearest** groups. At the moment it takes the first ones.
2. Translate the positions back with `inside` before you return them.
3. Write `recall_at(found, true)`.
=== starter
from points import dot
from flat import search_flat

def search_index(index: dict, vectors, query, k: int, probes: int) -> tuple[list[int], int]:
    near = range(probes)
    inside = [i for g in near for i in index["groups"][g]]
    best = search_flat([vectors[i] for i in inside], query, k)
    return [i for i, _ in best], len(inside)

def recall_at(found: list[int], true: list[int]) -> float:
    return 0.0
=== lines
near = range(probes) :: These are the first groups, not the nearest ones. Sort the group numbers by `dot(centre, query)`, highest first.
return [i for i, _ in best] :: `search_flat` searched a **shorter list**, so its positions count within `inside`. Translate back: `inside[i]`. Mixing up two numberings is a very common bug, and it returns plausible, wrong documents.
=== check
Finds it in the right group :: search_index(_ix(), _vs(), [0, 1], 1, 1)[0] == [3]
Compares only that group :: search_index(_ix(), _vs(), [0, 1], 1, 1)[1] == 2
All groups means exact :: search_index(_ix(), _vs(), [0, 1], 4, 2)[0] == [3, 2, 1, 0]
Recall :: recall_at([1, 2, 9], [1, 2, 3, 4]) == 0.5
=== helpers
def _vs(): return [[1.0, 0.0], [0.9, 0.1], [0.1, 0.9], [0.0, 1.0]]
def _ix(): return {"centres": [[1.0, 0.0], [0.0, 1.0]], "groups": [[0, 1], [2, 3]]}
=== hint
`near = sorted(range(len(centres)), key=lambda c: -dot(centres[c], query))[:probes]`. Recall: `len(set(found) & set(true)) / len(true)`.
=== solution
from points import dot
from flat import search_flat

def search_index(index: dict, vectors, query, k: int, probes: int) -> tuple[list[int], int]:
    centres = index["centres"]
    near = sorted(range(len(centres)), key=lambda c: -dot(centres[c], query))[:probes]
    inside = [i for g in near for i in index["groups"][g]]
    best = search_flat([vectors[i] for i in inside], query, k)
    return [inside[i] for i, _ in best], len(inside)

def recall_at(found: list[int], true: list[int]) -> float:
    return len(set(found) & set(true)) / len(true)
```

## What you have now

A search that is much faster, and a number that says honestly what it costs. The default settings of real databases prefer speed. So your own search may miss good results without anyone knowing, until somebody measures the recall.

Groups are one way. The method most systems use today works differently.
