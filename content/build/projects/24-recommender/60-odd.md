---
title: Anomaly detection: find what does not belong
stage: The parts that do the work
file: odd.py
gives: An alarm for things unlike everything you know
prod: The same function can spot strange questions to a chatbot, broken documents or unusual payments. It only tells you that something is different. Someone still has to look and decide whether it's a problem.
deep: embeddings#Other uses | incidents
---
Somebody sends in an "article" that is really an advertisement for a casino. You could write rules for casinos, but tomorrow it will be something else. The embeddings give you a more general way. A normal article has neighbours on the map. An advertisement stands alone. Finding such cases is called [[anomaly-detection]].

## How lonely is it?

Take the most similar known articles, average their similarity, and subtract it from 1:

```python
def loneliness(similarities, k=2):
    near = sorted(similarities, reverse=True)[:k]
    return 1 - sum(near) / len(near)

print("normal:", round(loneliness([0.9, 0.8, 0.1, 0.0]), 2))
print("strange:", round(loneliness([0.2, 0.1, 0.1, 0.0]), 2))
```

```output
normal: 0.15
strange: 0.85
```

Only the nearest ones count. A cooking article is far away from most others and still perfectly normal, because there are other cooking articles.

## How lonely is too lonely?

Do not guess a limit. Your normal articles can tell you. Calculate for each how lonely it is, sort the results, and draw the line so that 95% of them stay below it:

```python
import math

scores = sorted([0.12, 0.05, 0.3, 0.08, 0.1, 0.07, 0.06, 0.11, 0.09, 0.1])
share = 0.9
place = math.ceil(share * len(scores)) - 1
print("line:", scores[place], "at place", place)
```

```output
line: 0.12 at place 8
```

`math.ceil` rounds up. The `- 1` is there because places are counted from 0.

## A trap: everything is its own neighbour

When you calculate how lonely an article is, leave it out of the comparison. Otherwise it finds **itself**, with a similarity of 1, and looks less lonely than it is. To take a list without the item at position `i`, join what is before and after it:

```python
letters = ["a", "b", "c", "d"]
i = 2
print(letters[:i] + letters[i + 1:])
```

```output
['a', 'b', 'd']
```

```predict
Q: You forget to leave out the article itself. What goes wrong with the line?
- It gets too high, and strange articles slip through >> Finding itself makes each article look **less** lonely, so the numbers fall.
+ It gets too low, and normal articles raise the alarm >> A new article has no copy of itself in the list, so it seems lonelier than all the known ones.
- Nothing, the mistake is the same for all >> It is the same for all known ones, but not for new ones. That is the problem.
```

```build
=== task
1. In `loneliness`, use the `k` **most** similar vectors. At the moment it takes the least similar.
2. In `usual_line`, compare each vector with all the others, without itself.
=== starter
import math

def loneliness(vector: list[float], others: list[list[float]], k: int = 3) -> float:
    near = sorted((sum(a * b for a, b in zip(vector, o)) for o in others), )[:k]
    return 1 - sum(near) / len(near)

def usual_line(vectors: list[list[float]], k: int = 3, share: float = 0.95) -> float:
    scores = sorted(loneliness(v, vectors, k) for i, v in enumerate(vectors))
    return scores[math.ceil(share * len(scores)) - 1]
=== lines
vectors :: Every vector finds itself, with similarity 1. Everything looks less lonely than it is, the line is too low, and normal articles set off the alarm.
)[:k] :: Compares with the **least** similar ones. By that measure everything is lonely.
=== check
In the middle of friends :: loneliness([1, 0], [[1, 0], [1, 0], [0, 1]], 2) == 0
Far from all :: loneliness([1, 0], [[0, 1], [0, 1]], 2) == 1
A vector is not its own neighbour :: usual_line([[1, 0], [0, 1]], 1, 1) == 1
Most articles are normal :: sum(loneliness(v, [w for w in ALL if w is not v]) <= usual_line(ALL) for v in ALL) >= 22
A stranger is noticed :: loneliness(unit([1, -1, 1, -1, 1, -1]), ALL) > usual_line(ALL)
=== helpers
from library import VECTORS, unit
ALL = list(VECTORS.values())
=== hint
Sort the similarities from high to low, take `k`, average them.
=== solution
import math

def loneliness(vector: list[float], others: list[list[float]], k: int = 3) -> float:
    near = sorted((sum(a * b for a, b in zip(vector, o)) for o in others), reverse=True)[:k]
    return 1 - sum(near) / len(near)

def usual_line(vectors: list[list[float]], k: int = 3, share: float = 0.95) -> float:
    scores = sorted(loneliness(v, vectors[:i] + vectors[i + 1:], k) for i, v in enumerate(vectors))
    return scores[math.ceil(share * len(scores)) - 1]
```

## What you have now

An alarm that needs no rules about casinos. It works just as well for strange questions to a chatbot or unusual payments. It only says "this is different", though. Whether that is bad must be decided by a person.

All parts are ready. Now you combine them into one list.

```play Something new arrives
pick what = bread:Another bread recipe, mixed:A bit of everything, casino:Casino advertisement :: Sent in
range share = 0.7 1 0.05 0.95 :: Share of old articles that must pass
===
import view
from library import VECTORS, unit
from odd import loneliness, usual_line
new = {"bread": unit([0, 0, 0, 0, .1, 1]), "mixed": unit([1, 1, 1, 1, 1, 1]), "casino": unit([1, -1, 1, -1, 1, -1])}[what]
all_ = list(VECTORS.values()); line, s = usual_line(all_, share=share), loneliness(new, all_)
view.bars([("The line", line, f"{line:.2f}"), ("This one", s, f"{s:.2f}", "bad" if s > line else "good")], top=1.2)
view.say("A person should look at it." if s > line else "Looks like the rest.")
```
