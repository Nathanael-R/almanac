---
title: Walk through friends of friends
stage: The parts that do the work
file: graph.py
gives: The idea behind HNSW, the index most systems use
prod: In [[hnsw]], `m` is how many neighbours each vector is linked to, and `ef_search` is how many candidates it keeps while searching. The H stands for hierarchical: there are a few sparse layers on top for getting close quickly.
deep: vector-databases#HNSW, with your hands
---
Another way: connect every vector to its nearest neighbours. To search, start anywhere, always step to the friend closest to the target, and stop when no friend is closer. Like asking for directions in each village.

The danger is a dead end. So keep not one position, but the best few.

```build
=== task
Walk the graph from `start`. Keep the `ef` best visited points. Always expand the best point not yet expanded, and stop when it is worse than the worst of a full list of `ef`. Return `(best positions, how many were compared)`.
=== starter
from points import dot

def walk(vectors, friends: dict[int, list[int]], query, start: int, ef: int) -> tuple[list[int], int]:
    here, seen = start, {start}
    while True:
        seen |= set(friends[here])
        best = max(friends[here], key=lambda i: dot(vectors[i], query))
        if dot(vectors[best], query) <= dot(vectors[here], query):
            return [here], len(seen)
        here = best
=== lines
here, seen = start :: This version works with `ef = 1`: greedy, fast, easily stuck. Keep two collections: `best`, the top `ef` seen so far, and `todo`, the points whose friends you have not looked at.
return [here] :: It gives up at the first hill top. With a list of candidates it may go down a little to reach a higher hill. A larger `ef` means better recall and more comparisons. That is the whole trade.
=== check
Walks along a chain :: walk(_line(), _chain(), [0, 1], 0, 2)[0][0] == 9
Escapes a dead end :: walk(_trap(), {0: [1, 2], 1: [0], 2: [0, 3], 3: [2]}, [0, 1], 0, 3)[0][0] == 3 :: Point 1 looks better than 2, but only 2 leads to 3.
Returns at most ef, best first :: walk(_line(), _chain(), [0, 1], 0, 3)[0] == [9, 8, 7]
=== helpers
import math
def _line(): return [[math.cos(i * math.pi / 18), math.sin(i * math.pi / 18)] for i in range(10)]
def _chain(): return {i: [j for j in (i - 1, i + 1) if 0 <= j < 10] for i in range(10)}
def _trap(): return [[1.0, 0.0], [0.8, 0.5], [0.9, 0.3], [0.0, 1.0]]
=== hint
`score = lambda i: dot(vectors[i], query)`. Loop: `todo = [i for i in best if i not in expanded]`. If empty, stop. Expand `todo[0]`, add its unseen friends to `best`, sort by score, cut to `ef`. Keeping only `ef` gives you the stop rule for free.
=== solution
from points import dot

def walk(vectors, friends: dict[int, list[int]], query, start: int, ef: int) -> tuple[list[int], int]:
    score = lambda i: dot(vectors[i], query)
    best, seen, expanded = [start], {start}, set()
    while True:
        todo = [i for i in best if i not in expanded]
        if not todo:
            return best, len(seen)
        expanded.add(todo[0])
        new = [i for i in friends[todo[0]] if i not in seen]
        seen |= set(new)
        best = sorted(best + new, key=score, reverse=True)[:ef]
```

```play A map of friends
look :: Sweep the search effort. Where does more work stop finding more?
range ef = 1 60 1 5 :: ef_search
pick links = 6:6, 3:3, 16:16 :: Friends per vector (m)
===
from graph import walk
from flat import search_flat
from probing import recall_at
from points import VECTORS, QUERIES
import view, random
vs = VECTORS[:240]; r = random.Random(1)
friends = {i: [j for j, _ in search_flat(vs, v, links + 1) if j != i] for i, v in enumerate(vs)}
for i in friends: friends[i] = friends[i] + [r.randrange(240)]
res = [walk(vs, friends, q, 0, ef) for q in QUERIES]
rec = sum(recall_at(f[:5], [i for i, _ in search_flat(vs, q, 5)]) for (f, _), q in zip(res, QUERIES)) / len(QUERIES)
view.bars([("Recall at 5", rec, f"{rec:.0%}", "good" if rec > .9 else "bad"), ("Vectors compared", sum(n for _, n in res) / len(res) / 240, f"{sum(n for _, n in res) / len(res):.0f} of 240")])
```
