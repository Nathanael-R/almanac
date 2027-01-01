---
title: The denoiser: guess what was there
stage: The parts that do the work
file: denoiser.py
gives: The step a real model spends weeks learning
prod: In a real model, a large network makes this guess after training on many millions of pictures. It can't remember them all, so it learns what shapes, light and faces tend to look like. That's how it can draw something it has never seen.
deep: image-generation#The network only cleans | neural-networks
---
You get a noisy picture and must say what it looked like before. A large model learns this from millions of pictures. Your album has only 38, so you can work out the best possible answer: compare the noisy picture with every picture in the album, and see which ones fit.

## Not one answer, but a weighted average

With little noise it is obvious which picture it was. With a lot of noise, several are possible. Then the best guess is a mixture, in which those that fit better count more. You need three steps:

1. For each picture, calculate the **distance** to the noisy one.
2. Turn the distances into **weights** that add up to 1.
3. Add up all pictures, multiplied by their weights.

When you compare, remember that adding noise has made the picture paler, by the factor `√keep`. So compare with the paler version: `(x - √keep × p)²`, added up over all dots.

## The score, and a trap

The score of a picture is `-distance / (2 × (1 - keep))`. The less noise there is, the more a difference counts. The weights then come from `exp`, as in softmax. But these scores can be very large negative numbers:

```python
import math

scores = [-9000, -9002, -9500]
print([math.exp(s) for s in scores])
top = max(scores)
print([round(math.exp(s - top), 3) for s in scores])
```

```output
[0.0, 0.0, 0.0]
[1.0, 0.135, 0.0]
```

In the first line all are rounded to 0, because the numbers are too small for the computer. Then you would divide by 0. If you subtract the largest score first, the best one gets exactly 1, and the relations between them stay the same.

## The weighted average

```python
weights = [1.0, 0.5]
pictures = [[1.0, -1.0], [1.0, 1.0]]
total = sum(weights)
print([round(sum(w * p[i] for w, p in zip(weights, pictures)) / total, 2) for i in range(2)])
```

```output
[1.0, -0.33]
```

Where both pictures agree, the result is clear. Where they do not, it is grey.

```predict
Q: The input is almost pure noise. What does the best guess look like?
- One picture from the album, chosen by chance >> It would be badly wrong most of the time. The best guess is careful.
+ A grey blur, the average of everything >> Without information, the average makes the smallest error. Blurred pictures come from uncertainty.
- Noise >> The guess is about the clean picture, and clean ones contain no noise.
```

```build
=== task
Two things in `guess` are wrong:

1. Compare with the paler version of each picture: `root * d` instead of `d`.
2. `top` should be the highest score, so that it is subtracted before `exp`.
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

## What you have now

The heart of the whole process. In a real model, a large network makes this guess. It cannot remember millions of pictures, so it learns how shapes, light and faces usually look. That is why it can draw things that never existed.

A guess from pure noise is only a grey blur. How does it become a sharp picture?

```play From blur to certainty
range keep = 0 0.9 0.02 0.04 :: Share of the picture that is left
===
from album import ALBUM, EVERYTHING, static, show
from noise import add_noise
from denoiser import guess
n = add_noise(ALBUM["box"][4], keep, static(5))
show([max(-1, min(1, v)) for v in n], "What it gets"); show(guess(n, keep, EVERYTHING), "What it guesses")
```
