---
title: Look in a few shelves
stage: The parts that do the work
file: probing.py
gives: Search ten times faster, and a number for what it misses
prod: In pgvector you'd write `SET ivfflat.probes = 10`, and in FAISS it's `nprobe`. HNSW has `ef_search`, which does a similar job. The defaults are set for speed, so your search may be missing good results without you noticing.
deep: vector-databases#Approximate search | retrieval-evaluation
---
Now search only the groups whose centres are nearest to the question. This is **approximate nearest neighbour** search, or [[ann]]. The true best match may sit just across the border in a group you did not open.

So the honest question is: how many of the true ten did we find? That is [[recall]].

```build
=== task
`search_index` searches the `probes` nearest groups and returns `(positions, how many vectors were compared)`. `recall_at` returns the share of the true positions that were found.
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
