---
title: What does not belong here?
stage: The parts that do the work
file: odd.py
gives: An alarm for things unlike everything you know
prod: The same function can spot strange questions to a chatbot, broken documents or unusual payments. It only tells you that something is different. Someone still has to look and decide whether it's a problem.
deep: embeddings#Other uses | incidents
---
[[anomaly-detection]] turns the question around. Not "what is nearest?" but "is *anything* near?" A normal article has neighbours. An advertisement for casino chips, sent in as an article, has none.

How far is too far? Do not guess a number. Measure how far apart your normal articles are, and draw the line there.

```build
=== task
`loneliness` is 1 minus the average similarity to the `k` most similar of `others`. `usual_line` computes the loneliness of every vector **against the others, without itself**, and returns the value that `share` of them stay under or equal to: sort them and take position `ceil(share × n) - 1`.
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
