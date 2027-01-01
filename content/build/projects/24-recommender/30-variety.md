---
title: Variety: avoid five suggestions that are all alike
stage: The parts that do the work
file: variety.py
gives: A list with something for a second mood
prod: You can use this function on RAG search results too. If five chunks say the same thing, they push out the sixth one, which might have had the answer.
deep: advanced-retrieval | embeddings#Other uses
---
Someone reads one article about bread, and all five suggestions are about bread. Each is a good guess. Together they are boring, and there is a bigger problem. If the first guess is wrong, because the reader wanted something for one evening only, then **all** five are wrong.

## Choose one at a time

So do not simply take the five best. Choose one after the other, and each time ask two questions: how well does it fit the reader, and how similar is it to what is **already on the list**? The second one costs points. This is called **maximal marginal relevance**, or MMR.

`value = trade * score - (1 - trade) * likeness`

`trade` sets the balance. With 1, only the fit counts. With 0.5, both count equally. Here bread is already on the list, and two candidates compete for the second place:

```python
candidates = {"more bread": (0.9, 0.95), "knives": (0.7, 0.3)}
for trade in [1.0, 0.5]:
    for name, (score, likeness) in candidates.items():
        print(trade, name, round(trade * score - (1 - trade) * likeness, 2))
```

```output
1.0 more bread 0.9
1.0 knives 0.7
0.5 more bread -0.02
0.5 knives 0.2
```

With 0.5, the article on knives wins, although it fits a little less.

## Similar to which one?

There may be several articles on the list. What counts is the **most similar** one, so you take the maximum. At the start the list is empty, and `max` of nothing is an error, unless you give it a default:

```python
print(max([0.2, 0.8, 0.5]))
print(max([], default=0))
```

```output
0.8
0
```

```predict
Q: Two articles are nearly identical, and both fit the reader perfectly. `trade` is 0.5. What happens?
- Both come first >> The second one loses points as soon as the first is on the list.
+ One comes first, and the other moves far down >> It adds hardly anything new to the first one.
- Neither appears >> The first is chosen without any deduction, because the list is still empty.
```

```build
=== task
`mix(candidates, vectors, k, trade)` returns `k` ids. The loop is finished. In `value`, two things are wrong:

1. `alike` should be the highest similarity between this candidate and an id in `picked`, and 0 if nothing has been picked. `_dot` compares two vectors.
2. Being alike should cost points, not add them.
=== starter
def _dot(a, b):
    return sum(x * y for x, y in zip(a, b))

def mix(candidates: list[tuple[str, float]], vectors: dict, k: int = 5, trade: float = 0.7) -> list[str]:
    left, picked = dict(candidates), []
    while left and len(picked) < k:
        def value(key):
            score = left[key]
            alike = 0
            return trade * score + (1 - trade) * alike
        best = max(left, key=value)
        picked.append(best)
        del left[best]
    return picked
=== lines
0 :: Nothing is ever subtracted, so this is the plain ranking again.
trade * score + (1 - trade) * alike :: Rewards being alike. The list gets duller than before.
=== check
The best comes first :: mix([("a1", .9), ("b1", .8)], VECTORS, 2, .5)[0] == "a1"
With trade 1 it is the plain list :: mix(_near(), VECTORS, 5, 1) == [i for i, _ in _near()[:5]]
More subjects when mixed :: len({i[0] for i in mix(_near(), VECTORS, 5, .4)}) > len({i[0] for i, _ in _near()[:5]})
Nothing twice, nothing missing :: len(set(mix(_near(), VECTORS, 50, .5))) == len(_near())
=== helpers
from library import VECTORS
from nearest import nearest
from taste import taste
def _near(): return nearest(taste(["f1", "b1", "f2"], VECTORS), VECTORS, ["f1", "b1", "f2"], 15)
=== hint
Keep a dictionary of what is left. Take the best, remove it, repeat until `k` or nothing is left.
=== solution
def _dot(a, b):
    return sum(x * y for x, y in zip(a, b))

def mix(candidates: list[tuple[str, float]], vectors: dict, k: int = 5, trade: float = 0.7) -> list[str]:
    left, picked = dict(candidates), []
    while left and len(picked) < k:
        def value(key):
            score = left[key]
            alike = max((_dot(vectors[key], vectors[p]) for p in picked), default=0)
            return trade * score - (1 - trade) * alike
        best = max(left, key=value)
        picked.append(best)
        del left[best]
    return picked
```

## What you have now

A list with room for a second mood. You can use the same function for the passages that a search hands to a language model. If five of them say the same thing, they push out the sixth, which may contain the answer.

So far you have only compared texts. The readers know something that no text contains.

```play From narrow to wide
range trade = 0.1 1 0.1 1 :: Closeness against variety
===
import view
from library import TITLES, TOPICS, VECTORS
from taste import taste
from nearest import nearest
from variety import mix
h = ["f1", "b1", "f2"]; ids = mix(nearest(taste(h, VECTORS), VECTORS, h, 15), VECTORS, 5, trade)
view.table(["Suggestion", "Mostly about"], [[TITLES[i], TOPICS["abcdef".index(i[0])]] for i in ids]); view.figures([("Subjects on the page", len({i[0] for i in ids}))])
```
