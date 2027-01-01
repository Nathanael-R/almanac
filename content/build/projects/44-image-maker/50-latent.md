---
title: Latents: work on a small version
stage: The parts that do the work
file: latent.py
gives: Four times less work, and an idea of what it costs
prod: This is what "latent" means in latent diffusion. Real models learn how to shrink and unfold the picture, and they shrink it much more than you did. Small print and distant faces suffer first.
deep: image-generation#Why it happens in a small space | neural-networks
---
A picture with 1,024 × 1,024 dots in three colours has over three million numbers. Each of the twelve steps has to work through all of them. So there is an obvious idea: shrink the picture first, do all the work in the small version, and enlarge it at the end. The small version is called the **latent**, and it is the reason why image models run on ordinary graphics cards.

## Shrink

Every block of 2 × 2 dots becomes one, their average. The dots are in one flat list, so you have to calculate where they are. The dot in row `y` and column `x` is at `y * size + x`:

```python
size = 4
picture = [1, 1, 0, 0,
           1, 1, 0, 0,
           0, 0, 4, 4,
           0, 0, 4, 4]
x, y = 2, 2
print([picture[y * size + x], picture[y * size + x + 1], picture[(y + 1) * size + x], picture[(y + 1) * size + x + 1]])
print([(x, y) for y in range(0, size, 2) for x in range(0, size, 2)])
```

```output
[4, 4, 4, 4]
[(0, 0), (2, 0), (0, 2), (2, 2)]
```

The second line shows the corners of all blocks, in steps of 2.

## Unfold

On the way back, each small dot is written into four places. Two neighbouring rows of the large picture share one row of the small one. `//` divides and rounds down:

```python
print([(large, large // 2) for large in range(6)])
```

```output
[(0, 0), (1, 0), (2, 1), (3, 1), (4, 2), (5, 2)]
```

## What is lost?

An average cannot be turned back. Large areas survive, but fine stripes of one dot each become a uniform grey. To know how much is lost, shrink a picture, unfold it, and compare it with the original.

```predict
Q: An image model draws beautiful landscapes, but text on signs is unreadable. What does this have to do with the latent?
- Nothing, the model cannot spell >> That is part of it as well. But small letters have a second problem.
+ Fine details such as letters are smaller than what the latent can hold >> They disappear when it is shrunk, and cannot be brought back. Text in large letters works much better.
- The latent only knows landscapes >> It is only a smaller version of any picture.
```

```build
=== task
1. `shrink` should visit the corners of all blocks, in steps of 2.
2. `unfold` should read row `y // 2` and column `x // 2` of the small picture.

`loss` is finished and uses both.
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

## What you have now

A quarter of the work, and a clear idea of what it costs. Real models do not calculate simple averages, but have **learned** how to shrink and unfold, so they lose much less. The principle is the same.

You can now make whole pictures. Most people in companies want something else: to change a picture they already have.

```play What survives?
pick which = corner:A large shape, box:Thin lines, stripes:Very fine stripes :: Picture
===
from album import ALBUM, show
from latent import shrink, unfold, loss
import view
p = ALBUM[which][0]; show(p, "Before"); show(unfold(shrink(p, 8), 4), "Shrunk and unfolded")
view.figures([("Lost", f"{loss(p, 8):.0%}", "bad" if loss(p, 8) > .3 else "good")])
```
