---
title: Combine several rankings into one
stage: The working program
file: suggest.py
gives: Suggestions for anybody, new or old
prod: Real recommenders also have business rules, such as hiding items that are out of stock or not showing the same author five times. Keep them together in one step at the end, so the product and legal teams can see what they do.
deep: hybrid-and-reranking#Combine by rank, not by score | embeddings#Other uses
---
You have three sources of suggestions: articles close to the reader's taste, articles that others read together with the latest one, and favourites for newcomers. A reader wants to see **one** list. How do you combine them?

## Scores cannot be added

The first list has similarities, such as 0.93. The second has scores from counting, such as 0.31. They measure different things. If you add them, the list with the larger numbers simply wins.

But every list has an order. So forget the scores and use the **places**. An article gets points from each list it appears in: `1 / (10 + place)`. This is called [[rrf|reciprocal rank fusion]]:

```python
close = ["f2", "f3", "f4"]
friends = ["e1", "f3"]
points = {}
for ranking in (close, friends):
    for place, key in enumerate(ranking, 1):
        points[key] = points.get(key, 0) + 1 / (10 + place)
for key, p in sorted(points.items(), key=lambda pair: -pair[1]):
    print(key, round(p, 3))
```

```output
f3 0.167
f2 0.091
e1 0.091
f4 0.077
```

`f3` was second in both lists and is now first. Two sources agreeing means more than one first place. The 10 makes sure that the difference between place 1 and 2 is not too big. (`enumerate(ranking, 1)` starts counting at 1.)

## The whole path

| Step | From |
|---|---|
| Is there a usable profile? If not: `starters` | lesson 1 and 5 |
| 12 articles close to the profile | lesson 2 |
| what others read with the **newest** article | lesson 4 |
| join both lists by place | here |
| choose 5 with some variety | lesson 3 |

```predict
Q: A reader has read exactly one article, and it has been deleted since. What should they see?
- An error, the data is broken >> The data is fine. Deleting articles is a normal event.
- An empty box >> An empty box is a wasted one.
+ The favourites for newcomers >> `taste` returns `None`, because there is nothing usable. So this person is treated as new, although the history is not empty.
```

```build
=== task
Two lines in `suggest` are wrong:

1. Return the `starters` whenever there is no **profile**, not only when the history is empty.
2. Ask `also_read` for the **newest** article, which is the last in `known`, and leave out everything the reader has read already.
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

## What you have now

One function for everybody: new readers, faithful readers, and people whose articles have disappeared. In a real shop, this is also where the business rules belong, such as hiding what is sold out.

The suggestions look good. But you built them, so of course you think so. How do you find out whether they really are?
