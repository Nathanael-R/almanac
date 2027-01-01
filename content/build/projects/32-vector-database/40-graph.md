---
title: Graph search: walk from neighbour to neighbour
stage: The parts that do the work
file: graph.py
gives: The idea behind HNSW, the index most systems use
prod: In [[hnsw]], `m` is how many neighbours each vector is linked to, and `ef_search` is how many candidates it keeps while searching. The H stands for hierarchical: there are a few sparse layers on top for getting close quickly.
deep: vector-databases#HNSW, with your hands
---
You are looking for a house in an unknown region. In every village you ask which neighbouring village is closest to it, go there, and ask again. You reach your goal without ever seeing a map of everything. A graph index works the same way.

## Everybody knows their neighbours

When the index is built, each vector is connected to a few of its nearest ones, its **friends**. To search, start anywhere and always go to the friend that is closest to the question. Here with numbers on a line, looking for 9:

```python
friends = {0: [1, 2], 1: [0, 3], 2: [0, 5], 3: [1], 5: [2, 8], 8: [5, 9], 9: [8]}
here, target = 0, 9
while True:
    best = min(friends[here], key=lambda f: abs(f - target))
    print("at", here, "-> best friend", best)
    if abs(best - target) >= abs(here - target):
        break
    here = best
```

```output
at 0 -> best friend 2
at 2 -> best friend 5
at 5 -> best friend 8
at 8 -> best friend 9
at 9 -> best friend 8
```

It stops when no friend is closer than the current place.

## Dead ends

This simple walk can get stuck. Perhaps a place has no friend that is closer, although the goal lies behind a small detour. The remedy: do not keep one position but the best **few**, say `ef` of them. If one path ends, continue with the next best.

So you need three collections:

- `best`: the best `ef` points seen so far, sorted
- `seen`: everything you have looked at, so that nothing is compared twice
- `expanded`: points whose friends you have already visited

The loop takes the first point in `best` that is not yet expanded, adds its unseen friends, sorts, and cuts the list to `ef`. If every point in `best` is expanded, you are done.

```python
best, expanded = [4, 7, 2], {4}
print([i for i in best if i not in expanded])
new = [9, 1]
print(sorted(best + new, reverse=True)[:3])
```

```output
[7, 2]
[9, 7, 4]
```

Cutting the list gives you the stopping rule for free. Bad candidates fall out before anyone visits them.

```predict
Q: You double `ef`. What happens?
+ The search finds more and takes longer >> More candidates mean more detours that can lead to the goal, and more comparisons.
- The index gets larger >> `ef` belongs to the search. The size depends on how many friends each point has.
- It gets faster, because it is less often stuck >> It is stuck less often, but every extra candidate costs time.
```

```build
=== task
`walk(vectors, friends, query, start, ef)` works like the first example: greedy, with a single position. Rewrite it with the three collections. Return the list `best` and the number of points seen.

A small helper is useful: `score = lambda i: dot(vectors[i], query)`.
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

## What you have now

The core of [[hnsw]], the index behind most vector databases. The real one adds a few sparse layers on top, like motorways, to get near the goal quickly. Its settings are the ones you know: `m` is the number of friends, and `ef_search` the number of candidates.

Both fast methods work well as long as everybody searches everything. In a real product, hardly anybody does.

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
