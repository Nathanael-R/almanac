---
title: How sure may you be?
stage: The parts that do the work
file: interval.py
gives: An honest range instead of a proud number
prod: "83% of 12 questions" sounds good until you see that the real figure could be anywhere from 55% to 95%. Show the range next to the score, and people stop arguing over a three-point difference.
deep: maths-you-use#Statistics: is that better, or luck? | maths-you-use#Interval by hand
---
Suppose your new prompt passes 10 out of 12 test cases, 83%. That sounds impressive until you stop and ask: if you swapped in twelve different real user questions tomorrow, could the same prompt easily score 7 or 12? A tiny test set leaves a huge blur around the true pass rate, and acting on a two-point swing from twelve cases is just chasing luck.

A [[confidence-interval]] puts honest guardrails around your score, telling you the range of true pass rates that plausibly fit what you observed. Using the Wilson formula keeps the interval sensible even at extremes like 12 out of 12 (where the textbook formula absurdly claims zero uncertainty), and inverting it tells you upfront how many cases you actually need before a small gain becomes provable.

```build
=== task
Write the Wilson interval for `passed` out of `n`, with z = 1.96 for 95%. Also `cases_needed(margin)`: how many cases you need for plus or minus `margin`, in the worst case of 50%.
=== starter
import math

def wilson(passed: float, n: int, z: float = 1.96) -> tuple[float, float]:
    p = passed / n
    half = z * math.sqrt(p * (1 - p) / n)
    return p - half, p + half

def cases_needed(margin: float, z: float = 1.96) -> int:
    return 100
=== lines
half = z * math.sqrt( :: The schoolbook formula. With 12 of 12 passed it says "100%, give or take 0", which is nonsense. Wilson pulls the centre towards the middle: `centre = (p + z²/2n) / (1 + z²/n)`.
return 100 :: Turn the formula around: `z² · 0.25 / margin²`, rounded up. Half the margin needs **four times** the cases. That is why teams rarely prove a 1% improvement.
=== check
Perfect is not certain :: 0.7 < wilson(12, 12)[0] < 0.8 and wilson(12, 12)[1] > 0.999
Ten of twelve :: [round(x, 2) for x in wilson(10, 12)] == [0.55, 0.95]
More cases, narrower :: wilson(100, 120)[1] - wilson(100, 120)[0] < 0.15
Five points either way :: cases_needed(0.05) == 385
=== hint
`half = z * sqrt(p(1-p)/n + z²/(4n²)) / (1 + z²/n)`. Return `centre - half, centre + half`.
=== solution
import math

def wilson(passed: float, n: int, z: float = 1.96) -> tuple[float, float]:
    p, base = passed / n, 1 + z * z / n
    centre = (p + z * z / (2 * n)) / base
    half = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / base
    return centre - half, centre + half

def cases_needed(margin: float, z: float = 1.96) -> int:
    return math.ceil(z * z * 0.25 / margin ** 2)
```

```play How many cases do you need?
look :: Drag until the range is narrow enough to tell 85% from 90%.
range n = 10 1000 10 20 :: Test cases
pick rate = 85:85%, 50:50%, 98:98% :: Passed
===
from interval import wilson
import view
lo, hi = wilson(n * rate / 100, n)
view.lanes([("Could be", lo, hi, f"{lo:.0%} to {hi:.0%}", "good" if hi - lo < .1 else "bad")], end=1)
view.say(f"A change of {(hi - lo) / 2 * 100:.0f} points or less could be luck.")
```
