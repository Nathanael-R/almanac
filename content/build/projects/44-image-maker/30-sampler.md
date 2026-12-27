---
title: Step by step out of the noise
stage: The parts that do the work
file: sampler.py
gives: New pictures from nothing but a number
prod: Every sampling step runs the entire neural network from start to finish, which is why step count sets both speed and GPU cost, and why production teams often ship *distilled* models tuned for just 4 to 8 steps. Always store the [[seed]] alongside every generated image, since it is the only way to reproduce that exact output later.
deep: image-generation#Steps, seeds and speed | sampling
---
Ask a denoiser to leap straight from pure static to a finished picture in one jump, and it hedges its bets. Because almost any box or cross could hide inside random snow, a single guess averages them all together into a muddy grey blur.

Instead, we walk out of the static one small step at a time. At each stop, the denoiser predicts a clean image, we extract the leftover noise implied by that guess, and we re-mix them at a slightly cleaner level, say moving from 90% static to 80%. With a hint of shape now visible, the next guess commits to one crisp drawing, and twelve small steps turn snow into a sharp image.

```build
=== task
`step(x, keep, following, clean)` moves to the next level. First work out the noise that must be in `x`: `(x - √keep × clean) / √(1 - keep)`. Then mix `clean` with **that same noise** at the level `following`. `make` starts with `static(seed)`, goes through the schedule, and uses only pictures of `kind` if one is given. It returns the last picture, or all of them with `keep_all`.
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
