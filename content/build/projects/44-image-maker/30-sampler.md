---
title: Sampling: step by step out of the noise
stage: The parts that do the work
file: sampler.py
gives: New pictures from nothing but a number
prod: Each step runs the whole network, so twice the steps means twice the wait and twice the GPU cost. That's why there are *distilled* models that need only 4 to 8. Save the [[seed]] with each picture, or you won't be able to make the same one again.
deep: image-generation#Steps, seeds and speed | sampling
---
Start with pure noise and ask the denoiser for the finished picture. You get a grey blur, because at this point anything is possible, and the average of everything is grey.

The solution is to take only a **small step** in the direction of the guess. Then a hint of a shape is there. The next guess is a little more certain, because it has something to hold on to. After twelve steps, a blur has become a clear drawing.

## One step

You have a noisy picture `x` at the level `keep`, and the guess `clean`. You want to get to the slightly cleaner level `following`.

First find out what noise must be in `x`, if the guess is right. That is the formula from lesson 1, turned around:

`noise = (x - √keep × clean) / √(1 - keep)`

Then mix the guess with **this same noise** again, only with less of it:

```python
import math
from noise import add_noise

clean, noise = [1.0, -1.0], [0.5, 0.2]
x = add_noise(clean, 0.3, noise)
found = [(v - math.sqrt(0.3) * c) / math.sqrt(0.7) for v, c in zip(x, clean)]
print([round(v, 2) for v in found])
print([round(v, 2) for v in add_noise(clean, 0.6, found)])
```

```output
[0.5, 0.2]
[1.09, -0.65]
```

The noise was found again exactly. Why not simply throw it away? Because it decides **which** picture is made. Without it, everything drifts towards the same average.

## From level to level

```python
levels = [0.0, 0.3, 0.7, 1.0]
for keep, following in zip(levels, levels[1:]):
    print(keep, "->", following)
```

```output
0.0 -> 0.3
0.3 -> 0.7
0.7 -> 1.0
```

`zip(levels, levels[1:])` pairs every value with the next one.

## The seed

The beginning is noise from a random generator, and the [[seed]] is its starting number. The same seed gives the same noise, and so the same picture. Another seed gives another one.

```predict
Q: You double the number of steps from 12 to 24. What happens?
- The picture gets twice as good >> After a certain number, you see hardly any difference.
+ It takes twice as long, and may look a little better >> The model runs once for each step. That is why people look for the smallest number that is still good enough.
- You get a different kind of picture >> The seed decides mostly what appears.
```

```build
=== task
Two lines are wrong:

1. In `step`, calculate `rest`, the noise that is in `x`, with the formula above.
2. In `make`, go through all levels in pairs. At the moment it jumps to the end at once.
=== starter
import math
from album import ALBUM, EVERYTHING, static
from denoiser import guess
from noise import add_noise, schedule

def step(x: list[float], keep: float, following: float, clean: list[float]) -> list[float]:
    rest = [0.0 for _ in x]
    return add_noise(clean, following, rest)

def make(kind: str | None, seed: int, steps: int = 12, keep_all: bool = False):
    pictures = ALBUM[kind] if kind else EVERYTHING
    levels, x = schedule(steps), static(seed)
    path = [x]
    for keep, following in [(levels[0], 1.0)]:
        x = step(x, keep, following, guess(x, keep, pictures))
        path.append(x)
    return path if keep_all else x
=== lines
for keep, following in [(levels[0], 1.0)]: :: One jump, straight to the first guess. Whatever you ask for, you get the average of the album.
rest = [0.0 for _ in x] :: The noise is thrown away. All seeds then drift to the same middle.
=== check
Makes a real picture :: _known(make("box", 3))
Of the kind you asked for :: all(_kind(make(k, s)) == k for k in ALBUM for s in (1, 2))
Same seed, same picture :: make("cross", 5) == make("cross", 5)
Other seeds, other pictures :: len({tuple(round(v) for v in make("cross", s)) for s in range(12)}) >= 4
One step is a blur, twelve are sharp :: _sharp(make("box", 3, 1)) < .8 < .95 < _sharp(make("box", 3, 12))
Shows the way :: len(make("box", 3, 6, keep_all=True)) == 7
=== helpers
def _dist(a, b): return sum((x - y) ** 2 for x, y in zip(a, b))
def _known(p): return min(_dist(p, q) for q in EVERYTHING) < .5
def _kind(p): return min(ALBUM, key=lambda k: min(_dist(p, q) for q in ALBUM[k]))
def _sharp(p): return sum(abs(v) for v in p) / len(p)
=== hint
`zip(levels, levels[1:])` gives pairs: where you are, and where you go next.
=== solution
import math
from album import ALBUM, EVERYTHING, static
from denoiser import guess
from noise import add_noise, schedule

def step(x: list[float], keep: float, following: float, clean: list[float]) -> list[float]:
    rest = [(v - math.sqrt(keep) * c) / math.sqrt(1 - keep) for v, c in zip(x, clean)]
    return add_noise(clean, following, rest)

def make(kind: str | None, seed: int, steps: int = 12, keep_all: bool = False):
    pictures = ALBUM[kind] if kind else EVERYTHING
    levels, x = schedule(steps), static(seed)
    path = [x]
    for keep, following in zip(levels, levels[1:]):
        x = step(x, keep, following, guess(x, keep, pictures))
        path.append(x)
    return path if keep_all else x
```

## What you have now

A generator. A number goes in, and a new picture comes out. Save the seed with every picture, or you will never be able to make it again.

`make` can already be told which kind it should draw, by letting it guess only from these pictures. Real models listen less obediently, and that is why there is a control for it.

```play How many steps are enough?
range steps = 1 16 1 2 :: Steps
range seed = 1 9 1 1 :: Seed
===
from album import show
from sampler import make
import view
p = make("cross", int(seed), int(steps)); show([max(-1, min(1, v)) for v in p])
view.figures([("Sharpness", f"{min(1, sum(abs(v) for v in p) / len(p)):.0%}"), ("Runs of the network", int(steps))])
```
