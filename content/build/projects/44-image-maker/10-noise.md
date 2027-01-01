---
title: Add noise in exact amounts
stage: The parts that do the work
file: noise.py
gives: Any amount of noise, on demand
prod: This list is the **noise schedule**. Image libraries offer several and call them *schedulers*. You can try another one to get better or faster pictures without changing the model.
deep: image-generation#Noise in, picture out | maths-you-use
---
How do you teach a program to draw? "Draw something out of nothing" is a hopeless exercise. Nobody can say what the right answer would be. But there is a clever detour. "This picture is a little dirty, clean it" is an exercise with a clear solution. And you can make as many of these as you like: take a good picture and make it dirty yourself. Whoever can clean very well can, in the end, clean a picture out of pure noise. This is the idea of [[diffusion]].

So first you need to make pictures dirty, in **exactly known** amounts.

## The pictures

Every picture is a flat list of 64 numbers, from -1 for dark to 1 for light:

```python
from album import ALBUM

print({kind: len(pictures) for kind, pictures in ALBUM.items()})
box = ALBUM["box"][0]
for y in range(8):
    print("".join("#" if v > 0 else "." for v in box[y * 8:(y + 1) * 8]))
```

```output
{'box': 9, 'cross': 9, 'stripes': 12, 'corner': 8}
######..
#....#..
#....#..
#....#..
#....#..
######..
........
........
```

**Noise** is a list of random numbers around 0, like the snow on an old television.

## Mix picture and noise

`keep` says how much of the picture is left. At 1 it is clean, and at 0 it is only noise. You might think of `keep × picture + (1 - keep) × noise`. But then the mixture gets weaker in the middle:

```python
import math

keep = 0.5
print("without roots:", round(keep ** 2 + (1 - keep) ** 2, 2))
print("with roots:   ", round(math.sqrt(keep) ** 2 + math.sqrt(1 - keep) ** 2, 2))
```

```output
without roots: 0.5
with roots:    1.0
```

These numbers show the strength of the mixture. With square roots it is always 1. That matters, because a model would otherwise learn from pale pictures that it never meets later. So the formula is `√keep × picture + √(1 - keep) × noise`.

## The schedule

You need a list of values for `keep`, from nearly 0 to 1, one for each step. This is the **noise schedule**. A cosine works well, because it changes slowly at both ends and quickly in the middle:

```python
import math

steps = 4
for i in range(steps + 1):
    print(i, round(math.cos((1 - i / steps) * math.pi / 2) ** 2, 2))
```

```output
0 0.0
1 0.15
2 0.5
3 0.85
4 1.0
```

In your version, a factor of 0.98 is added, so that it does not start at exactly 0. Something must always be left of the picture, or you would divide by zero later.

```predict
Q: You add noise to a picture with `keep` = 1. What do you get?
- Pure noise >> That would be `keep` = 0.
+ The picture itself, unchanged >> √1 × picture + √0 × noise. Nothing of the noise is left.
- An error >> Zero times something is allowed.
```

```build
=== task
1. `schedule(steps)` runs in the wrong direction. It should go up from nearly 0 to 1, as in the example, with the factor 0.98.
2. In `add_noise`, the square root for the noise is missing.
=== starter
import math

def schedule(steps: int) -> list[float]:
    return [math.cos(i / steps * 0.98 * math.pi / 2) ** 2 for i in range(steps + 1)]

def add_noise(picture: list[float], keep: float, noise: list[float]) -> list[float]:
    return [math.sqrt(keep) * p + (1 - keep) * n for p, n in zip(picture, noise)]
=== lines
(1 - keep) * n :: Without the roots, the mixture shrinks in the middle. The model would learn from pictures that it never meets later.
i / steps * 0.98 :: Runs backwards, from clean to noise. That is the way to train, not the way to draw.
=== check
Starts almost empty, ends clean :: schedule(10)[0] < 0.01 and schedule(10)[-1] == 1 and len(schedule(10)) == 11
Always rising :: schedule(20) == sorted(schedule(20))
Keep 1 changes nothing :: add_noise([1.0, -1.0], 1, [5.0, 5.0]) == [1.0, -1.0]
Keep 0 is only noise :: add_noise([1.0, -1.0], 0, [5.0, 5.0]) == [5.0, 5.0]
The strength stays the same :: abs(_power(add_noise(ALBUM["stripes"][0] * 40, 0.5, static(1, 2560))) - 1) < 0.1
=== helpers
from album import ALBUM, static
def _power(p): return sum(v * v for v in p) / len(p)
=== hint
`math.cos(x) ** 2` is cos².
=== solution
import math

def schedule(steps: int) -> list[float]:
    return [math.cos((1 - i / steps) * 0.98 * math.pi / 2) ** 2 for i in range(steps + 1)]

def add_noise(picture: list[float], keep: float, noise: list[float]) -> list[float]:
    return [math.sqrt(keep) * p + math.sqrt(1 - keep) * n for p, n in zip(picture, noise)]
```

## What you have now

An endless supply of exercises with solutions: dirty pictures for which you know the clean one. In the experiment, find out up to which amount you can still recognise the shape.

Now somebody has to solve the exercises.

```play Until when can you still see it?
range keep = 0 1 0.05 0.5 :: Share of the picture that is left
===
from album import ALBUM, static, show
from noise import add_noise
show([max(-1, min(1, v)) for v in add_noise(ALBUM["cross"][4], keep, static(2))])
```
