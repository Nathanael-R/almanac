---
title: Pull harder towards the words
stage: The parts that do the work
file: guidance.py
gives: The two settings everybody asks about: guidance and the negative prompt
prod: Image tools call this **classifier-free guidance**, or CFG. It runs the network twice per step, so it takes twice the work. If you turn it up too far, the colours look burnt and the pictures all start to look the same.
deep: image-generation#Following your words | sampling#The controls
---
Models tend to follow the prompt only half-heartedly. The trick is to ask twice, once with your words and once without. The difference is what your words changed. Then go further in that direction.

A **negative prompt** uses the same formula: instead of "without words", ask for what you do *not* want, and move away from it.

```build
=== task
`push(plain, wanted, strength)` returns `plain + strength × (wanted - plain)` for each dot, kept between -1 and 1. `guided` makes a picture like `make`, but in each step it guesses twice: with the pictures of `kind`, and with those of `avoid` (or `EVERYTHING` if none is given), and pushes.
=== starter
from album import ALBUM, EVERYTHING, static
from denoiser import guess
from noise import schedule
from sampler import step

def push(plain: list[float], wanted: list[float], strength: float) -> list[float]:
    return [max(-99.0, min(99.0, w + strength * (p - w))) for p, w in zip(plain, wanted)]

def guided(kind: str, seed: int, strength: float = 3, steps: int = 12, avoid: str | None = None) -> list[float]:
    others = EVERYTHING
    levels, x = schedule(steps), static(seed)
    for keep, following in zip(levels, levels[1:]):
        clean = push(guess(x, keep, others), guess(x, keep, ALBUM[kind]), strength)
        x = step(x, keep, following, clean)
    return x
=== lines
w + strength * (p - w) :: Pushes the wrong way. The harder you pull, the less you get what you asked for.
max(-99.0, min(99.0, :: The values leave the range of real pictures, and every step makes it worse. This is what "burnt" pictures are.
EVERYTHING :: The negative prompt is accepted and ignored. Nobody gets an error.
=== check
Strength 0 ignores you :: push([.5], [-.5], 0) == [.5]
Strength 1 is the plain wish :: push([.5], [-.5], 1) == [-.5]
More goes further, but not too far :: push([.2], [.4], 2) == [.6000000000000001] and push([.2], [.9], 9) == [1.0]
Makes what you want :: _near(guided("box", 4, 3), ALBUM["box"]) < 3
Uses the negative prompt :: guided("box", 4, 1.5, 1) != guided("box", 4, 1.5, 1, avoid="cross")
=== helpers
def _near(p, qs): return min(sum((a - b) ** 2 for a, b in zip(p, q)) for q in qs)
=== hint
The loop is the one from `make`. Only the guess changes.
=== solution
from album import ALBUM, EVERYTHING, static
from denoiser import guess
from noise import schedule
from sampler import step

def push(plain: list[float], wanted: list[float], strength: float) -> list[float]:
    return [max(-1.0, min(1.0, p + strength * (w - p))) for p, w in zip(plain, wanted)]

def guided(kind: str, seed: int, strength: float = 3, steps: int = 12, avoid: str | None = None) -> list[float]:
    others = ALBUM[avoid] if avoid else EVERYTHING
    levels, x = schedule(steps), static(seed)
    for keep, following in zip(levels, levels[1:]):
        clean = push(guess(x, keep, others), guess(x, keep, ALBUM[kind]), strength)
        x = step(x, keep, following, clean)
    return x
```

```play Turn it up
look :: At 0 your words are ignored. Look at what happens to the picture at 15.
pick strength = 0:0, 1:1, 3:3, 15:15 :: Guidance
range seed = 1 9 1 4 :: Seed
===
from album import show
from guidance import guided
show(guided("corner", int(seed), strength))
```
