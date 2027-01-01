---
title: Build an index by clustering
stage: The parts that do the work
file: clusters.py
gives: An index: groups of similar vectors, each with a centre
prod: This is **IVF**, or `ivfflat` in pgvector, where `lists` sets the number of clusters. The clusters are based on whatever data is there when you build the index. If the table is almost empty at that point, they'll be poor until you rebuild.
deep: vector-databases#Approximate search
---
In a library, you do not look at every book to find one about cooking. You go to the shelf for cooking. The books were sorted once, and every search afterwards is quick. You do the same with vectors: put similar ones in groups, and later look only into the groups that fit. A structure that is prepared to make searching faster is called an **index**.

## Who decides on the shelves?

Nobody has labelled the vectors, so the groups have to be found automatically. The best-known method is **k-means**:

1. Choose some vectors as the first **centres**.
2. Put every vector into the group of its nearest centre.
3. Move each centre to the middle of its group.
4. Repeat steps 2 and 3 a few times.

Here is one round with ordinary numbers:

```python
numbers = [1, 2, 3, 20, 21, 25]
centres = [1, 2]
for round_number in range(3):
    groups = [[], []]
    for n in numbers:
        nearest = min(range(2), key=lambda c: abs(centres[c] - n))
        groups[nearest].append(n)
    centres = [sum(g) / len(g) for g in groups]
    print(groups, centres)
```

```output
[[1], [2, 3, 20, 21, 25]] [1.0, 14.2]
[[1, 2, 3], [20, 21, 25]] [2.0, 22.0]
[[1, 2, 3], [20, 21, 25]] [2.0, 22.0]
```

The first centres were badly chosen, right next to each other. After three rounds the groups are what you would have drawn by hand.

`min(range(2), key=...)` returns the **number** of the nearest centre. For vectors you need the highest dot product, so it becomes `max`.

## The middle of several vectors

Add up the first numbers of all vectors, then the second ones, and so on. Then `unit` brings the result back to length 1:

```python
from points import unit

group = [[1.0, 0.0], [0.6, 0.8]]
summed = [sum(v[d] for v in group) for d in range(2)]
print(summed, [round(x, 2) for x in unit(summed)])
```

```output
[1.6, 0.8] [0.89, 0.45]
```

A group can also end up empty. Then there is no middle, and its centre stays where it was.

```predict
Q: You build the index on the first day, when there are only 50 documents. A year later there are 500,000. What is wrong with it?
- Nothing, new vectors are put into the nearest group >> They are, but the centres come from 50 old documents.
+ The groups do not fit the data any more >> The centres were chosen from a tiny sample. Rebuild the index from time to time.
- It can no longer be read >> It works. It only works badly, and nothing tells you that.
```

```build
=== task
`build_index(vectors, n, rounds)` returns the centres and the groups. The groups contain positions, not vectors.

1. In `assign`, put each vector into the group of the centre with the highest dot product. At the moment all go into group 0.
2. Before the `return`, repeat `rounds` times: assign, and replace each centre with the middle of its group, scaled with `unit`. Leave the centre of an empty group alone.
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

## What you have now

3,000 vectors on sorted shelves. In pgvector this kind of index is called `ivfflat`, and the setting `lists` is the number of groups.

The sorting has cost some time. Next, you find out what it buys, and what it costs you in return.
