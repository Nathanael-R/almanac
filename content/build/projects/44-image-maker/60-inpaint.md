---
title: Change one corner, keep the rest
stage: The parts that do the work
file: inpaint.py
gives: The tool people really use: edit a part of a picture
prod: This is **inpainting**. Most companies want to edit a picture they already have: change the background, remove a cable, extend an edge. The customer's product mustn't change at all, so compare those pixels one by one.
deep: image-generation#Editing | multimodal#Generating media
---
Half of the picture is yours, the other half shall be new, and both must fit together. The solution is almost cheeky. After every step, put the known part back, with just as much noise as the rest has at that moment. The model sees it and fills the gap to match.

```build
=== task
`mask` holds 1 where the original stays and 0 where new content goes. After each step, overwrite the kept dots with the original **noised to the level just reached**, using fresh noise. Do every level `rounds` times: go back up with `dirty_again` and repeat, so that the new part has time to adapt to the old. At the end, kept dots must equal the original exactly.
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

```play Fill the gap
pick part = 16:The top quarter is kept, 32:The top half is kept, 48:Three quarters are kept :: Mask
range seed = 1 9 1 2 :: Seed
===
from album import ALBUM, show
from inpaint import inpaint
p = ALBUM["box"][2]; n = int(part)
show([v if i < n else 0 for i, v in enumerate(p)], "You give"); show(inpaint(p, [1] * n + [0] * (64 - n), "box", int(seed)), "It fills")
```
