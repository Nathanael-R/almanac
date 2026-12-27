---
title: Guess what was there
stage: The parts that do the work
file: denoiser.py
gives: The step a real model spends weeks learning
prod: In a real model, a large network makes this guess after training on many millions of pictures. It can't remember them all, so it learns what shapes, light and faces tend to look like. That's how it can draw something it has never seen.
deep: image-generation#The network only cleans | neural-networks
---
You get a noisy picture and must say what was underneath. Your album is small, so you can do it perfectly: compare with every picture in it. The closer one is, the more it counts. The average, with these weights, is the best possible guess.

```predict
Q: The input is almost pure noise. What does the best guess look like?
- One picture from the album, chosen at random >> Then it would be badly wrong most of the time. The best guess plays safe.
+ A grey blur, the average of everything >> Exactly. With no information, the average has the smallest error. Blurred pictures come from uncertainty.
- Noise >> The guess is about the clean picture, and clean pictures contain no noise.
```

```build
=== task
For each picture `p`, the distance is the sum of `(x - √keep × p)²` over all dots. Its score is `-distance / (2 × (1 - keep))`. Turn the scores into weights with [[softmax]] and return the weighted average. **Subtract the highest score before `exp`**: these numbers are so small that Python rounds them all to 0. If `keep` is 1, return `noisy` unchanged.
=== starter
import math

def guess(noisy: list[float], keep: float, pictures: list[list[float]]) -> list[float]:
    if keep >= 1:
        return noisy
    root = math.sqrt(keep)
    scores = [-sum((v - d) ** 2 for v, d in zip(noisy, p)) / (2 * (1 - keep)) for p in pictures]
    top = 0
    weights = [math.exp(s - top) for s in scores]
    total = sum(weights)
    return [sum(w * p[i] for w, p in zip(weights, pictures)) / total for i in range(len(noisy))]
=== lines
top = 0 :: With little noise, scores reach -10,000. `exp` of that is 0 for every picture, and you divide by zero.
v - d :: The picture was made paler when noise was added. Compare with the paler version.
=== check
Almost clean: finds the picture :: _close(guess(add_noise(P, .9, static(1)), .9, EVERYTHING), P)
No division by zero :: _close(guess(add_noise(P, .9999, static(1)), .9999, EVERYTHING), P)
Pure noise: a grey blur :: max(abs(a - b) for a, b in zip(guess(static(1), 1e-9, EVERYTHING), _mean())) < .05
Clean stays clean :: guess(P, 1, EVERYTHING) == P
=== helpers
from album import ALBUM, EVERYTHING, static
from noise import add_noise
P = ALBUM["cross"][4]
def _close(a, b): return max(abs(x - y) for x, y in zip(a, b)) < .05
def _mean(): return [sum(c) / len(c) for c in zip(*EVERYTHING)]
=== hint
Three lines of lists: scores, weights, then for each dot the sum of weight times value.
=== solution
import math

def guess(noisy: list[float], keep: float, pictures: list[list[float]]) -> list[float]:
    if keep >= 1:
        return noisy
    root = math.sqrt(keep)
    scores = [-sum((v - root * d) ** 2 for v, d in zip(noisy, p)) / (2 * (1 - keep)) for p in pictures]
    top = max(scores)
    weights = [math.exp(s - top) for s in scores]
    total = sum(weights)
    return [sum(w * p[i] for w, p in zip(weights, pictures)) / total for i in range(len(noisy))]
```

```play From blur to certainty
range keep = 0 0.9 0.02 0.04 :: Share of the picture that is left
===
from album import ALBUM, EVERYTHING, static, show
from noise import add_noise
from denoiser import guess
n = add_noise(ALBUM["box"][4], keep, static(5))
show([max(-1, min(1, v)) for v in n], "What it gets"); show(guess(n, keep, EVERYTHING), "What it guesses")
```
