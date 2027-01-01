---
title: Inpainting: change one part, keep the rest
stage: The parts that do the work
file: inpaint.py
gives: The tool people really use: edit a part of a picture
prod: This is **inpainting**. Most companies want to edit a picture they already have: change the background, remove a cable, extend an edge. The customer's product mustn't change at all, so compare those pixels one by one.
deep: image-generation#Editing | multimodal#Generating media
---
A shop has a good photo of a shoe, but the background is ugly. Nobody wants a **new** shoe. The product has to stay exactly as it is, and only the rest should change. This is called **inpainting**.

A **mask** says what stays: 1 for keep, and 0 for new. The question is how the new part can fit the old one. If you simply cut and paste, you see the seam.

## Put the known part back, at every step

After each step, overwrite the kept dots with the original. The model sees them in the next step, and fills the gap so that it fits.

```python
new, known, mask = [0.1, 0.2, 0.3], [9, 9, 9], [1, 0, 1]
print([known[i] if mask[i] else new[i] for i in range(3)])
```

```output
[9, 0.2, 9]
```

There is a subtle point here. In the middle of the process, the whole picture is still noisy. If you put in the **clean** original, a sharp half stands next to a noisy one, and that confuses the model. So first add as much noise to the original as the rest has at this moment. At the last step this is zero, so in the end the kept dots are exactly the original ones.

## Go back and try again

One problem remains. In the first steps, the new part chooses a shape before it has taken much notice of the old one. So repeat each level several times: go a step back into the noise, and forward again. Each time, the two halves adapt a little more to each other.

```python
rounds = 3
for level in ["very noisy", "less noisy"]:
    for again in range(rounds):
        back = again < rounds - 1
        print(level, "| round", again + 1, "| go back:", back)
```

```output
very noisy | round 1 | go back: True
very noisy | round 2 | go back: True
very noisy | round 3 | go back: False
less noisy | round 1 | go back: True
less noisy | round 2 | go back: True
less noisy | round 3 | go back: False
```

After the last round you do not go back, but on to the next level.

```predict
Q: The new background is beautiful, but the shoe has changed very slightly. Is that acceptable?
- Yes, nobody will notice >> Customers receive a shoe that looks different from the picture, and that causes returns and complaints.
+ No, compare the kept dots one by one with the original >> With a mask, they can and must be exactly the same. This can be checked automatically.
- Only if the colour stays the same >> The shape and the details belong to the product too.
```

```build
=== task
Three things in `inpaint` are wrong:

1. Repeat each level `rounds` times, not once.
2. Add noise to the original, at the level `following`, before you put it in: `add_noise(original, following, [dice.gauss(0, 1) for _ in original])`.
3. Use the known dots where the mask is **1**, and the new ones elsewhere. Here it is the wrong way round.
=== starter
import math, random
from album import ALBUM, static
from denoiser import guess
from noise import add_noise, schedule
from sampler import step

def dirty_again(x: list[float], now: float, before: float, dice: random.Random) -> list[float]:
    left = before / now
    return [math.sqrt(left) * v + math.sqrt(1 - left) * dice.gauss(0, 1) for v in x]

def inpaint(original: list[float], mask: list[int], kind: str, seed: int, steps: int = 12, rounds: int = 4) -> list[float]:
    levels, x, dice = schedule(steps), static(seed), random.Random(seed)
    for keep, following in zip(levels, levels[1:]):
        for again in range(1):
            new = step(x, keep, following, guess(x, keep, ALBUM[kind]))
            known = original
            new = [new[i] if mask[i] else known[i] for i in range(len(new))]
            x = dirty_again(new, following, keep, dice) if again < rounds - 1 else new
    return x
=== lines
original :: The kept part is clean while the rest is still noise. The two halves do not match in strength, and the model is misled.
new[i] if mask[i] else known[i] :: The wrong way round: the customer's product is redrawn and the hole keeps its place.
for again in range(1): :: One pass only. The new half decided on a shape before it had looked at yours, and the edge does not match.
=== check
The kept part is untouched :: all(a == b for a, b, m in zip(_fill(), P, TOP) if m)
The gap fits :: sum((a - b) ** 2 for a, b in zip(_fill(), P)) < 1
Fits for other seeds too :: sum(sum((a - b) ** 2 for a, b in zip(inpaint(P, TOP, "cross", s), P)) < 1 for s in range(10)) >= 8
=== helpers
P = ALBUM["cross"][4]
TOP = [1] * 32 + [0] * 32
def _fill(): return inpaint(P, TOP, "cross", 3)
=== hint
Two loops: over the levels, and inside it over the rounds. Go back up only if another round follows.
=== solution
import math, random
from album import ALBUM, static
from denoiser import guess
from noise import add_noise, schedule
from sampler import step

def dirty_again(x: list[float], now: float, before: float, dice: random.Random) -> list[float]:
    left = before / now
    return [math.sqrt(left) * v + math.sqrt(1 - left) * dice.gauss(0, 1) for v in x]

def inpaint(original: list[float], mask: list[int], kind: str, seed: int, steps: int = 12, rounds: int = 4) -> list[float]:
    levels, x, dice = schedule(steps), static(seed), random.Random(seed)
    for keep, following in zip(levels, levels[1:]):
        for again in range(rounds):
            new = step(x, keep, following, guess(x, keep, ALBUM[kind]))
            known = add_noise(original, following, [dice.gauss(0, 1) for _ in original])
            new = [known[i] if mask[i] else new[i] for i in range(len(new))]
            x = dirty_again(new, following, keep, dice) if again < rounds - 1 else new
    return x
```

## What you have now

The editing tool behind "remove this object" and "new background". And a check that you can explain to a lawyer: the kept part is unchanged, dot by dot.

The parts are ready. Now your pictures should leave the program, as files that everyone can open.

```play Fill the gap
pick part = 16:The top quarter is kept, 32:The top half is kept, 48:Three quarters are kept :: Mask
range seed = 1 9 1 2 :: Seed
===
from album import ALBUM, show
from inpaint import inpaint
p = ALBUM["box"][2]; n = int(part)
show([v if i < n else 0 for i, v in enumerate(p)], "You give"); show(inpaint(p, [1] * n + [0] * (64 - n), "box", int(seed)), "It fills")
```
