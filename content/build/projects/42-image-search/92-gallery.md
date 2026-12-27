---
title: Find pictures that look alike
stage: The working program
file: gallery.py
gives: Search a folder with a picture, and find copies nobody knew about
prod: Shops use this for "more like this", and marketplaces use it to find stolen photos. They'd get the vectors from a trained model such as CLIP or SigLIP, but the gallery code would look much the same.
deep: multimodal | embeddings
---
Now the tiles pay off. For every tile, note **how bright** it is and **how much happens** in it, sideways and downwards. Put these notes in one row, and you have a vector: an [[embedding]] made by hand.

It is a simple one. It knows light and texture, not meaning. A trained model gives better vectors, and that is the only line you would replace.

```build
=== task
`embed_image(image)` resizes to 16 × 16, cuts tiles of 4, and gives three numbers per tile: average brightness, average change to the right neighbour, average change to the pixel below. Then `unit_length`. `Gallery.add(name, image)` stores it. `like(image, k)` returns `[(name, score)]`, best first. `twins(line)` lists pairs whose score is at least `line`.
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
