---
title: Work on a small version
stage: The parts that do the work
file: latent.py
gives: Four times less work, and an idea of what it costs
prod: This is the *latent* in latent diffusion. Real models learn the shrinking and unfolding too, and shrink much further. Fine print and small faces are the first things to suffer, and now you know why.
deep: image-generation#Why it happens in a small space | neural-networks
---
A photo with 1024 × 1024 dots has three million numbers, and every step touches all of them. So shrink the picture first, do the whole noise business in the small version, and unfold it at the end. The small version is called the **latent**.

```build
=== task
`shrink` replaces each 2 × 2 block with its average. `unfold` writes each value into a 2 × 2 block again. `loss` is the average absolute difference between a picture and the same picture shrunk and unfolded. `size` is the number of dots per row.
=== starter
def shrink(picture: list[float], size: int) -> list[float]:
    def block(x, y):
        return (picture[y * size + x] + picture[y * size + x + 1] + picture[(y + 1) * size + x] + picture[(y + 1) * size + x + 1]) / 4
    return [block(x, y) for y in range(size // 2) for x in range(size // 2)]

def unfold(small: list[float], half: int) -> list[float]:
    return [small[y * half + x] for y in range(half * 2) for x in range(half * 2)]

def loss(picture: list[float], size: int) -> float:
    back = unfold(shrink(picture, size), size // 2)
    return sum(abs(a - b) for a, b in zip(picture, back)) / len(picture)
=== lines
for y in range(size // 2) for x in range(size // 2)] :: Reads one corner of the picture and ignores the other three.
y * half + x :: Steps outside the small picture. Two rows of the large one share one row of the small one.
=== check
A quarter of the numbers :: len(shrink(ALBUM["box"][0], 8)) == 16
Averages blocks :: shrink([1, 1, 0, 0, 1, 1, 0, 0, 0, 0, 4, 4, 0, 0, 4, 4], 4) == [1, 0, 0, 4]
Unfolds again :: unfold([1, 2, 3, 4], 2) == [1, 1, 2, 2, 1, 1, 2, 2, 3, 3, 4, 4, 3, 3, 4, 4]
Large shapes survive :: loss([1.0] * 64, 8) == 0
Fine stripes are lost :: loss(ALBUM["stripes"][0], 8) == 1
=== helpers
from album import ALBUM
=== hint
The dot in row `y`, column `x` is `picture[y * size + x]`.
=== solution
def shrink(picture: list[float], size: int) -> list[float]:
    def block(x, y):
        return (picture[y * size + x] + picture[y * size + x + 1] + picture[(y + 1) * size + x] + picture[(y + 1) * size + x + 1]) / 4
    return [block(x, y) for y in range(0, size, 2) for x in range(0, size, 2)]

def unfold(small: list[float], half: int) -> list[float]:
    return [small[(y // 2) * half + x // 2] for y in range(half * 2) for x in range(half * 2)]

def loss(picture: list[float], size: int) -> float:
    back = unfold(shrink(picture, size), size // 2)
    return sum(abs(a - b) for a, b in zip(picture, back)) / len(picture)
```

```play What survives?
pick which = corner:A large shape, box:Thin lines, stripes:Very fine stripes :: Picture
===
from album import ALBUM, show
from latent import shrink, unfold, loss
import view
p = ALBUM[which][0]; show(p, "Before"); show(unfold(shrink(p, 8), 4), "Shrunk and unfolded")
view.figures([("Lost", f"{loss(p, 8):.0%}", "bad" if loss(p, 8) > .3 else "good")])
```
