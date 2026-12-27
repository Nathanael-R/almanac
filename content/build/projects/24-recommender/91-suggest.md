---
title: One list from three ideas
stage: The working program
file: suggest.py
gives: Suggestions for anybody, new or old
prod: Real recommenders also have business rules, such as hiding items that are out of stock or not showing the same author five times. Keep them together in one step at the end, so the product and legal teams can see what they do.
deep: hybrid-and-reranking#Combine by rank, not by score | embeddings#Other uses
---
You now have three separate signals for what a reader might enjoy next: starter picks for brand-new visitors, articles close to their overall taste vector, and items other readers opened right after their latest article. Bringing those signals together into one list is trickier than adding their raw scores, because a cosine similarity of `0.82` and a co-reading count of `14` live on completely different scales.

The clean fix (the same trick behind hybrid search) is [[rrf]] (Reciprocal Rank Fusion): ignore the raw numbers and combine each item's **rank position** in both lists using `1 / (10 + place)`. Items that rank near the top of both lists rise straight to the front, newcomers fall back smoothly to starter favourites, and a final diversity pass keeps the top five from feeling repetitive.

```build
=== task
`suggest(history, others, k)`: without a known history, return `starters`. Otherwise take the 12 `nearest` to the reader's `taste`, and the `also_read` list for the **newest** article, without anything already read. An id gets `1 / (10 + place)` from each list that contains it, places from 1. Hand all of them, with the sum as score divided by the highest sum, to `mix`, and return `k` ids.
=== starter
from library import RATINGS, VECTORS
from nearest import nearest
from newcomer import starters
from taste import taste
from together import also_read
from variety import mix

def suggest(history: list[str], others: list[list[str]], k: int = 5, trade: float = 0.8) -> list[str]:
    profile = taste(history, VECTORS)
    if not history:
        return starters(RATINGS, k)
    known = [key for key in history if key in VECTORS]
    close = [key for key, _ in nearest(profile, VECTORS, history, 12)]
    friends = [key for key, _ in also_read(known[0], others, 12) if True]
    points = {}
    for ranking in (close, friends):
        for place, key in enumerate(ranking, 1):
            points[key] = points.get(key, 0) + 1 / (10 + place)
    top = max(points.values())
    return mix([(key, p / top) for key, p in points.items()], VECTORS, k, trade)
=== lines
if not history: :: Somebody whose only article was deleted has a history and no profile. They get an error page.
if True :: The second list brings back what they have already read.
also_read(known[0], others, 12) :: Follows the first article they ever opened, not the one they are reading now.
=== check
Newcomers get the favourites :: suggest([], OTHERS, 5) == starters(RATINGS, 5) and suggest(["gone"], OTHERS, 5) == starters(RATINGS, 5)
Never what they know :: all(not set(suggest(h, OTHERS, 5)) & set(h) for h in OTHERS[:20])
Always five different ones :: all(len(set(suggest(h, OTHERS, 5))) == 5 for h in OTHERS[:20])
Follows the last article :: suggest(["f1", "f2", "c2"], [["c2", "e4"]] * 9, 5) != suggest(["c2", "f2", "f1"], [["c2", "e4"]] * 9, 5) and "e4" in suggest(["f1", "f2", "c2"], [["c2", "e4"]] * 9, 5)
=== helpers
from library import RATINGS, READERS
from newcomer import starters
OTHERS = list(READERS.values())
=== hint
Two lists of ids, one dictionary of sums: `points[key] = points.get(key, 0) + 1 / (10 + place)`.
=== solution
from library import RATINGS, VECTORS
from nearest import nearest
from newcomer import starters
from taste import taste
from together import also_read
from variety import mix

def suggest(history: list[str], others: list[list[str]], k: int = 5, trade: float = 0.8) -> list[str]:
    profile = taste(history, VECTORS)
    if profile is None:
        return starters(RATINGS, k)
    known = [key for key in history if key in VECTORS]
    close = [key for key, _ in nearest(profile, VECTORS, history, 12)]
    friends = [key for key, _ in also_read(known[-1], others, 12) if key not in history]
    points = {}
    for ranking in (close, friends):
        for place, key in enumerate(ranking, 1):
            points[key] = points.get(key, 0) + 1 / (10 + place)
    top = max(points.values())
    return mix([(key, p / top) for key, p in points.items()], VECTORS, k, trade)
```
