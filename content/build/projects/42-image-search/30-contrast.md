---
title: One map for pictures and words
stage: The parts that do the work
file: contrast.py
gives: Search across two worlds that have nothing in common
prod: CLIP was trained this way on 400 million pictures and captions from the web. Text embedding models are too. A question and its answer are pulled closer together, and everything else is pushed away.
deep: multimodal#Searching pictures and mixed documents | embeddings#How it learned what "similar" means
---
A picture and its caption share no pixels and no letters. How can they get similar vectors? Take pairs that belong together. Pull each pair together, and push it away from all the other pairs in the batch. This is [[contrastive-learning]].

Here each picture and each text is a point that may move. A real model moves its weights instead, so that it also works for new pictures.

```build
=== task
`similarity_table` returns the dot product of every text with every picture. In `train_maps`, for each text: pull its own picture closer and push the others away, in proportion to the softmax of the row. Then do the same for the pictures.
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
