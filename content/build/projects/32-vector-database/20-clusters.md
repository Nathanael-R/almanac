---
title: Sort the shelves
stage: The parts that do the work
file: clusters.py
gives: An index: groups of similar vectors, each with a centre
prod: Production systems call this **IVF** (`ivfflat` in pgvector, where `lists` sets the number of clusters). Because cluster centres are learned from whatever data exists at build time, creating the index on an almost empty table locks in poor shelves until you rebuild it.
deep: vector-databases#Approximate search
---
Comparing a query against every vector works brilliantly for thousands of items, yet at a few million vectors it becomes painfully slow. A library solves the exact same scaling problem by shelving similar books together: when you want a cookbook, you walk straight to the cooking aisle instead of opening every book in the building.

To build those shelves automatically for vectors, you use **k-means** clustering. Start by picking `n` initial cluster centres, assign every vector to its closest centre, then move each centre to the average of the vectors assigned to it, and repeat for a few rounds. At query time you will only need to inspect the nearest handful of clusters, skipping almost the entire database.

```build
=== task
Return `{"centres": [...], "groups": [[positions], ...]}`. Start with every `len // n`-th vector as a centre. Do `rounds` rounds of assigning and moving, then a final assignment.
=== starter
from points import dot, unit

def build_index(vectors: list[list[float]], n: int, rounds: int = 3) -> dict:
    step = max(1, len(vectors) // n)
    centres = [vectors[i * step] for i in range(n)]

    def assign():
        groups = [[] for _ in centres]
        for i, v in enumerate(vectors):
            groups[0].append(i)
        return groups

    return {"centres": centres, "groups": assign()}
=== lines
groups[0].append(i) :: Find the centre with the highest dot product: `max(range(len(centres)), key=lambda c: dot(centres[c], v))`.
return {"centres" :: Before this: `for _ in range(rounds)`, assign, then replace each centre by the average of its group, brought back to length 1 with `unit`. An empty group keeps its old centre. Otherwise you average nothing and crash.
=== check
Every vector is in one group :: sorted(i for g in _ix()["groups"] for i in g) == list(range(6))
Similar ones share a group :: sorted(map(sorted, _ix()["groups"])) == [[0, 1, 2], [3, 4, 5]]
Centres move :: _ix()["centres"][0] != _vs()[0] and abs(sum(x * x for x in _ix()["centres"][0]) - 1) < 1e-9
Survives an empty group :: len(build_index([[1.0, 0.0]] * 4, 2)["groups"]) == 2
=== helpers
def _vs(): return [unit(v) for v in [[1, 0], [1, .1], [1, .2], [0, 1], [.1, 1], [.2, 1]]]
def _ix(): return build_index(_vs(), 2)
=== hint
Moving a centre: `unit([sum(vectors[i][d] for i in g) for d in range(len(vectors[0]))])`. Dividing by the count is not needed, because `unit` rescales anyway.
=== solution
from points import dot, unit

def build_index(vectors: list[list[float]], n: int, rounds: int = 3) -> dict:
    step = max(1, len(vectors) // n)
    centres = [vectors[i * step] for i in range(n)]

    def assign():
        groups = [[] for _ in centres]
        for i, v in enumerate(vectors):
            groups[max(range(len(centres)), key=lambda c: dot(centres[c], v))].append(i)
        return groups

    for _ in range(rounds):
        for c, g in enumerate(assign()):
            if g:
                centres[c] = unit([sum(vectors[i][d] for i in g) for d in range(len(vectors[0]))])
    return {"centres": centres, "groups": assign()}
```
