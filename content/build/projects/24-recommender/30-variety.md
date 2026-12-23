---
title: Not five times the same
stage: The parts that do the work
file: variety.py
gives: A list with something for a second mood
prod: The same function cleans up search results for RAG. Five chunks that say the same thing waste the context, and the sixth, different one had the answer.
deep: advanced-retrieval | embeddings#Other uses
---
Read one article on bread, and the five closest are all about bread. Each is a good guess, and together they are a dull page. If the first guess is wrong, all five are wrong.

**Maximal marginal relevance** fixes it with one idea: a candidate loses points for being like something already on the list.

```build
=== task
`candidates` are `(id, score)`. Pick `k` ids one at a time. The value of a candidate is `trade * score - (1 - trade) * likeness`, where `likeness` is its highest similarity to an id **already picked** (0 for the first). Take the highest value each time.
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
