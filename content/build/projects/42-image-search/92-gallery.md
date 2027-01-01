---
title: Find similar pictures and copies
stage: The working program
file: gallery.py
gives: Search a folder with a picture, and find copies nobody knew about
prod: Shops use this for "more like this", and marketplaces use it to find stolen photos. They'd get the vectors from a trained model such as CLIP or SigLIP, but the gallery code would look much the same.
deep: multimodal | embeddings
---
You could compare two pictures dot by dot. But if one is a little darker or has been moved a little, all the dots are different, although a person sees the same picture. You need a description that ignores such small things. In other words, you need an embedding.

## A vector made by hand

Cut each picture into tiles and write down three facts for each one:

1. how bright it is, on average
2. how much changes from left to right
3. how much changes from top to bottom

Why are the last two needed? Because brightness alone cannot tell patterns apart:

```python
from patches import patches
from pictures import picture

for kind in ["stripes", "chessboard"]:
    t = patches(picture(kind), 4)[0]
    across = [abs(t[i] - t[i + 1]) for i in range(16) if i % 4 != 3]
    down = [abs(t[i] - t[i + 4]) for i in range(12)]
    print(kind, "| bright", sum(t) / 16, "| across", sum(across) / 12, "| down", sum(down) / 12)
```

```output
stripes | bright 0.5 | across 1.0 | down 0.0
chessboard | bright 0.5 | across 1.0 | down 1.0
```

Both are equally bright. But stripes that go from top to bottom change only sideways, and a chessboard changes in both directions.

A tile is a flat list of 16 numbers, in four rows of four. So the neighbour on the right of `t[i]` is `t[i + 1]`, except at the end of a row, where `i % 4 == 3`. The one below is `t[i + 4]`.

With 16 tiles this gives 48 numbers. After `unit_length`, you can compare with the dot product.

## Every pair only once

To find copies, compare every picture with every other. Take care that you do not compare a picture with itself, and that you do not find each pair twice:

```python
names = ["a", "b", "c"]
for i, a in enumerate(names):
    for b in names[i + 1:]:
        print(a, b)
```

```output
a b
a c
b c
```

`names[i + 1:]` contains only those that come after the current one.

```predict
Q: Your handmade vector is used on photos. For a photo of a dog on grass, it finds a photo of a green sofa. Why?
- There is a mistake in the comparison >> It works as designed.
+ It knows light and texture, not meaning >> Both have similar brightness in similar places. Only a trained model knows what a dog is.
- 48 numbers are too few >> More numbers of this kind would not know any better what a dog is.
```

```build
=== task
Two lines are wrong:

1. In `embed_image`, add the average change across (divided by 12) and down (divided by 12) for each tile, not only the brightness.
2. In `twins`, compare each picture only with those that come after it.
=== starter
from contrast import unit_length
from imagefile import resize
from patches import patches

def embed_image(image: list[list[float]]) -> list[float]:
    out = []
    for t in patches(resize(image, 16), 4):
        across = [abs(t[i] - t[i + 1]) for i in range(16) if i % 4 != 3]
        down = [abs(t[i] - t[i + 4]) for i in range(12)]
        out += [sum(t) / 16]
    return unit_length(out)

class Gallery:
    def __init__(self):
        self.vectors = {}

    def add(self, name: str, image: list[list[float]]) -> None:
        self.vectors[name] = embed_image(image)

    def like(self, image: list[list[float]], k: int) -> list[tuple[str, float]]:
        q = embed_image(image)
        scored = [(name, round(sum(a * b for a, b in zip(q, v)), 4)) for name, v in self.vectors.items()]
        return sorted(scored, key=lambda s: (-s[1], s[0]))[:k]

    def twins(self, line: float = 0.99) -> list[tuple[str, str, float]]:
        names, out = list(self.vectors), []
        for i, a in enumerate(names):
            for b in names:
                score = sum(x * y for x, y in zip(self.vectors[a], self.vectors[b]))
                if score >= line:
                    out.append((a, b, round(score, 4)))
        return out
=== lines
out += [sum(t) / 16] :: Only brightness. Stripes and a chessboard have the same average and look the same to it.
names :: Every picture is its own twin, and every pair appears twice.
=== check
48 numbers of length 1 :: len(embed_image(picture("night"))) == 48 and abs(sum(x * x for x in embed_image(picture("night"))) - 1) < 1e-9
Finds itself first :: all(_g().like(picture(k), 1)[0][0] == k for k in KINDS)
Any size works :: _g().like(resize(picture("sunset"), 40), 1)[0][0] == "sunset"
A little darker is still the same picture :: _g().like([[v * 0.8 for v in r] for r in picture("sunset")], 1)[0][0] == "sunset"
Texture counts, not only brightness :: dict(_g().like(picture("stripes"), 9))["chessboard"] < 0.97
Finds the copy, once :: _copy() == [("copy", "sunset")]
=== helpers
from pictures import KINDS, picture
def _g():
    g = Gallery()
    for k in KINDS: g.add(k, picture(k))
    return g
def _copy(): g = _g(); g.add("copy", [[min(1, v * 1.02) for v in r] for r in picture("sunset")]); return [tuple(sorted(p[:2])) for p in g.twins(0.995)]
=== hint
A tile is a flat list of 16. The right neighbour of `t[i]` is `t[i + 1]`, unless `i % 4 == 3`. The pixel below is `t[i + 4]`.
=== solution
from contrast import unit_length
from imagefile import resize
from patches import patches

def embed_image(image: list[list[float]]) -> list[float]:
    out = []
    for t in patches(resize(image, 16), 4):
        across = [abs(t[i] - t[i + 1]) for i in range(16) if i % 4 != 3]
        down = [abs(t[i] - t[i + 4]) for i in range(12)]
        out += [sum(t) / 16, sum(across) / 12, sum(down) / 12]
    return unit_length(out)

class Gallery:
    def __init__(self):
        self.vectors = {}

    def add(self, name: str, image: list[list[float]]) -> None:
        self.vectors[name] = embed_image(image)

    def like(self, image: list[list[float]], k: int) -> list[tuple[str, float]]:
        q = embed_image(image)
        scored = [(name, round(sum(a * b for a, b in zip(q, v)), 4)) for name, v in self.vectors.items()]
        return sorted(scored, key=lambda s: (-s[1], s[0]))[:k]

    def twins(self, line: float = 0.99) -> list[tuple[str, str, float]]:
        names, out = list(self.vectors), []
        for i, a in enumerate(names):
            for b in names[i + 1:]:
                score = sum(x * y for x, y in zip(self.vectors[a], self.vectors[b]))
                if score >= line:
                    out.append((a, b, round(score, 4)))
        return out
```

## What you have now

A gallery that finds similar pictures, and copies even if they are a little darker or smaller. If you replace `embed_image` with a trained model such as CLIP, it also understands content. Everything else stays the same.

The last step is a program that can deal with a real folder.
