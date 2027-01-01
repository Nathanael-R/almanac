---
title: Contrastive learning: one map for pictures and words
stage: The parts that do the work
file: contrast.py
gives: Search across two worlds that have nothing in common
prod: CLIP was trained this way on 400 million pictures and captions from the web. Text embedding models are too. A question and its answer are pulled closer together, and everything else is pushed away.
deep: multimodal#Searching pictures and mixed documents | embeddings#How it learned what "similar" means
---
You type "bright sky over dark ground" and want to find the picture of the sunset. A text consists of letters and a picture of dots. They have nothing in common that you could compare. For the search to work, both need vectors on the **same map**, with matching pairs close together.

## Learn from pairs

On the web there are hundreds of millions of pictures with a caption. Each picture and its caption are a pair. The model learns from them with a simple rule:

- **Pull** each picture and its own caption closer together.
- **Push** it away from all other captions.

This is [[contrastive-learning]]. The famous model CLIP was trained in this way.

## Why pushing is necessary

What if you only pull? Then there is a lazy solution: put **everything** on the same point. All pairs are perfectly close, and all others are too. A search finds nothing any more. This is called **collapse**.

```python
def dot(a, b):
    return sum(x * y for x, y in zip(a, b))

collapsed = {"sunset": [1.0, 0.0], "night": [1.0, 0.0]}
useful = {"sunset": [1.0, 0.0], "night": [0.0, 1.0]}
text = [1.0, 0.0]
print("collapsed:", {k: dot(text, v) for k, v in collapsed.items()})
print("useful:   ", {k: dot(text, v) for k, v in useful.items()})
```

```output
collapsed: {'sunset': 1.0, 'night': 1.0}
useful:    {'sunset': 1.0, 'night': 0.0}
```

## Whom to push hardest?

A wrong picture that is far away does not disturb anybody. One that is close is a real danger of confusion. So each gets a share of the push according to how similar it is. You know the function that turns similarities into shares from the attention project, softmax:

```python
import math

similarity = {"sunset": 0.6, "stripes": 0.5, "night": -0.8}
sharp = 5.0
pull = {k: math.exp(sharp * s) for k, s in similarity.items()}
total = sum(pull.values())
print({k: round(p / total, 2) for k, p in pull.items()})
```

```output
{'sunset': 0.62, 'stripes': 0.38, 'night': 0.0}
```

For the text about the sunset, the picture of the stripes is the dangerous one. The night picture is hardly touched. `sharp` controls how strongly the closest are preferred.

The new direction is therefore: towards the own picture, minus the average of all pictures weighted by these shares.

`target[d] = own[d] - sum(share × other[d])`

```predict
Q: You train only with pulling. All pairs end up with a similarity of 1.0. Is that a success?
- Yes, better than 1.0 is not possible >> Also look at the pairs that do **not** belong together.
+ No, the wrong pairs very likely have 1.0 as well >> Everything has moved to one point. What counts is the gap between right and wrong.
- Yes, but only for these pictures >> Not even for these. The search cannot tell them apart.
```

```build
=== task
`similarity_table` is finished. In `train_maps`, `target` is only the own partner so far, so it only pulls. For each `n`:

1. Calculate `math.exp(sharp * similarity)` between `mine` and every `maps[b][m]`, and turn these into shares.
2. Calculate `target`: for each of the 4 numbers, the partner's value minus the sum of `share × maps[b][m][d]` over all names.
=== starter
import math, random

def unit_length(v):
    n = math.sqrt(sum(x * x for x in v)) or 1
    return [x / n for x in v]

def similarity_table(maps: dict, names: list[str]) -> list[list[float]]:
    return [[sum(a * b for a, b in zip(maps["text"][t], maps["image"][p])) for p in names] for t in names]

def train_maps(names: list[str], rounds: int, rate: float = 0.1, sharp: float = 5.0) -> dict:
    r = random.Random(3)
    maps = {k: {n: unit_length([r.gauss(0, 1) for _ in range(4)]) for n in names} for k in ("text", "image")}
    for _ in range(rounds):
        for a, b in (("text", "image"), ("image", "text")):
            for n in names:
                mine = maps[a][n]
                target = maps[b][n]
                maps[a][n] = unit_length([x + rate * t for x, t in zip(mine, target)])
    return maps
=== lines
maps = {k: :: Two sets of points at random places. At the start, a text is no closer to its picture than to any other.
target = maps[b][n] :: Only pulling. The easiest way to please this is to move **everything to one point**: all pairs are perfectly close, and search is worthless. That is called **collapse**. Pushing the others away prevents it.
rate * t for x, t :: Subtract the average of the others, weighted by the softmax of `sharp * similarity`: the most confusing wrong ones are pushed hardest. These are the **hard negatives** people talk about.
=== check
The table has texts as rows :: len(similarity_table(train_maps(["a", "b"], 0), ["a", "b"])) == 2
Pairs find each other :: _right(300) == 4
Before training they do not :: _right(0) < 4
Wrong ones are far apart :: _gap() > 0.5 :: Pull towards your partner minus the weighted average of all partners.
=== helpers
from pictures import KINDS
def _t(n): return similarity_table(train_maps(KINDS, n), KINDS)
def _right(n): return sum(row.index(max(row)) == i for i, row in enumerate(_t(n)))
def _gap():
    t = _t(300); return min(t[i][i] - max(t[i][j] for j in range(4) if j != i) for i in range(4))
=== hint
`w = [math.exp(sharp * dot(mine, maps[b][m])) for m in names]`, divide by the sum. `target[d] = maps[b][n][d] - sum(w[k] * maps[b][m][d] for k, m in enumerate(names))`.
=== solution
import math, random

def unit_length(v):
    n = math.sqrt(sum(x * x for x in v)) or 1
    return [x / n for x in v]

def similarity_table(maps: dict, names: list[str]) -> list[list[float]]:
    return [[sum(a * b for a, b in zip(maps["text"][t], maps["image"][p])) for p in names] for t in names]

def train_maps(names: list[str], rounds: int, rate: float = 0.1, sharp: float = 5.0) -> dict:
    r = random.Random(3)
    maps = {k: {n: unit_length([r.gauss(0, 1) for _ in range(4)]) for n in names} for k in ("text", "image")}
    for _ in range(rounds):
        for a, b in (("text", "image"), ("image", "text")):
            for n in names:
                mine = maps[a][n]
                pull = [math.exp(sharp * sum(x * y for x, y in zip(mine, maps[b][m]))) for m in names]
                share = [p / sum(pull) for p in pull]
                target = [maps[b][n][d] - sum(s * maps[b][m][d] for s, m in zip(share, names)) for d in range(4)]
                maps[a][n] = unit_length([x + rate * t for x, t in zip(mine, target)])
    return maps
```

## What you have now

Texts and pictures on one map. In the experiment you can watch the pairs find each other. Here each picture is moved individually. A real model changes its **weights** instead, so it also works for pictures it has never seen.

This is how the great models are made. For your own program you now need something more down to earth: pictures from files.

```play Watch them sort themselves out
look :: Drag from 0. Matching pairs move together, all others apart.
range rounds = 0 300 10 0 :: Training rounds
===
from contrast import train_maps, similarity_table
from pictures import KINDS
import view
view.grid(similarity_table(train_maps(KINDS, rounds), KINDS), KINDS, [f"text: {k}" for k in KINDS], "Text against picture. The diagonal should win.")
```

```work Lena, support
"Can the assistant search our 40,000 product photos by description?"
- "Only if somebody tags them all by hand." >> That was true ten years ago.
+ "Yes, with a [[multimodal]] embedding model. Let me test it on 50 real searches first, our products are unusual." >> General models know shoes and sunsets. Whether they know your valve fittings is a question for a test, not a guess.
- "Send all photos with every question." >> 40,000 pictures at 1,500 tokens each. Do the multiplication.
```
