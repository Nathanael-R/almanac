---
title: Guidance and the negative prompt
stage: The parts that do the work
file: guidance.py
gives: The two settings everybody asks about
prod: Image tools call this **classifier-free guidance**, or CFG. It runs the network twice per step, so it takes twice the work. If you turn it up too far, the colours look burnt and the pictures all start to look the same.
deep: image-generation#Following your words | sampling#The controls
---
You ask an image model for "a red bicycle in the snow", and get a bicycle that is more or less red, with a bit of white. Models tend to follow the words only half-heartedly. There is a trick for that, and every image tool has it as a slider called **guidance** or CFG.

## Ask twice

In each step, the model makes two guesses:

- `plain`: the guess without your words
- `wanted`: the guess with your words

The difference between them is what your words have changed. Then go further in this direction than the model did by itself:

`result = plain + strength × (wanted - plain)`

```python
plain, wanted = 0.2, 0.4
for strength in [0, 1, 3, 8]:
    result = plain + strength * (wanted - plain)
    print(strength, round(result, 2), "->", round(max(-1.0, min(1.0, result)), 2))
```

```output
0 0.2 -> 0.2
1 0.4 -> 0.4
3 0.8 -> 0.8
8 1.8 -> 1.0
```

At 0 your words are ignored, and at 1 you get the normal guess. Above that, they are exaggerated. If it goes too far, the values leave the range of real pictures. `max(-1.0, min(1.0, ...))` cuts them off. If everything is cut off, the picture looks burnt.

## Say what you do not want

With a **negative prompt** you say what should *not* appear. It needs no new formula. For `plain`, you simply take the guess for the unwanted thing. The step then leads away from it and towards what you want:

```python
unwanted, wanted = 0.5, 0.1
print(round(unwanted + 2 * (wanted - unwanted), 2))
```

```output
-0.3
```

The result lies further away from 0.5 than the plain wish did.

```predict
Q: Somebody complains: "With guidance at 20, my pictures match the words, but they all look alike and the colours are too strong." What do you say?
- The model is broken >> It is doing exactly what the slider says.
+ Turn it down. The strong push leaves no room for variety >> Everything is pressed to the edge of what is possible. Often a value in the lower range is best.
- Use more steps >> Then it does the same, only more slowly.
```

```build
=== task
1. `push` goes in the wrong direction. Use the formula above, and keep the result between -1 and 1.
2. In `guided`, `others` should be the pictures of the kind `avoid`, if one is given, and otherwise `EVERYTHING`.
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

## What you have now

The two best-known controls, and you know what they do. They have a price: each step needs two guesses instead of one, so it takes twice as long.

Speaking of time, a real photo has not 64 numbers but three million.

```play Turn it up
look :: At 0 your words are ignored. Look at what happens to the picture at 15.
pick strength = 0:0, 1:1, 3:3, 15:15 :: Guidance
range seed = 1 9 1 4 :: Seed
===
from album import show
from guidance import guided
show(guided("corner", int(seed), strength))
```
