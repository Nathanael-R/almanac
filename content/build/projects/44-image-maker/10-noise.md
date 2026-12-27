---
title: Ruin a picture, exactly
stage: The parts that do the work
file: noise.py
gives: Any amount of noise, on demand
prod: This list is the **noise schedule**. Image libraries offer several and call them *schedulers*. You can try another one to get better or faster pictures without changing the model.
deep: image-generation#Noise in, picture out | maths-you-use
---
A model cannot learn "draw something from nothing". It can learn "this picture is a little dirty, clean it". So take good pictures, add noise in known amounts, and you have endless exercises with solutions. That is [[diffusion]].

`keep` says how much of the picture is left: 1 is the clean picture, 0 is pure noise.

```build
=== task
`schedule(steps)` returns `steps + 1` values of `keep`, from nearly 0 up to exactly 1: `cos²((1 - i/steps) × 0.98 × π/2)`. `add_noise` mixes: `√keep × picture + √(1 - keep) × noise`.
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

```play Until when can you still see it?
range keep = 0 1 0.05 0.5 :: Share of the picture that is left
===
from album import ALBUM, static, show
from noise import add_noise
show([max(-1, min(1, v)) for v in add_noise(ALBUM["cross"][4], keep, static(2))])
```
