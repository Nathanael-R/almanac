---
title: Confidence intervals: how sure may you be?
stage: The parts that do the work
file: interval.py
gives: An honest range instead of a proud number
prod: "83% of 12 questions" sounds good until you see that the real figure could be anywhere from 55% to 95%. Show the range next to the score, and people stop arguing over a three-point difference.
deep: maths-you-use#Statistics: is that better, or luck? | maths-you-use#Interval by hand
---
Your new prompt passes 10 of 12 questions, 83%. The old one passed 9. Is the new one better? Suppose you had written twelve other questions, equally hard. Would it be 10 again? It could just as well be 8 or 12.

## See how much is luck

Take a system that is right **exactly 80%** of the time, and give it an exam with twelve questions, again and again:

```python
import random

rng = random.Random(1)
for n in [12, 400]:
    exams = [sum(rng.random() < 0.8 for _ in range(n)) / n for _ in range(8)]
    print(n, "questions:", [f"{e:.0%}" for e in exams])
```

```output
12 questions: ['83%', '75%', '100%', '67%', '75%', '100%', '75%', '67%']
400 questions: ['78%', '78%', '80%', '79%', '81%', '81%', '77%', '81%']
```

It is the same system each time. With twelve questions, the results jump all over the place. With 400 they stay close to 80%.

## Give a range

So do not report only "83%". Add the range in which the true value probably lies. This is the [[confidence-interval]]. With "95% confidence", the method is right in 95 of 100 cases.

There is a well-known simple formula, and it has an embarrassing weakness:

```python
import math

def simple(passed, n):
    p = passed / n
    half = 1.96 * math.sqrt(p * (1 - p) / n)
    return round(p - half, 2), round(p + half, 2)

print(simple(10, 12), simple(12, 12))
```

```output
(0.62, 1.04) (1.0, 1.0)
```

For 10 of 12 the range goes beyond 100%, which is impossible. For 12 of 12 it says "100%, no doubt whatsoever", after twelve questions.

The **Wilson interval** repairs both. It pulls the centre a little towards the middle, more strongly if there are few questions. With `z = 1.96` for 95%:

- `base = 1 + z²/n`
- `centre = (p + z²/(2n)) / base`
- `half = z × √( p(1−p)/n + z²/(4n²) ) / base`

You do not have to learn this by heart. You have to know what it is for.

## How many questions do you need?

You can also turn it around. For a range of plus or minus `margin`, you need about `z² × 0.25 / margin²` questions. The margin is squared, so for a range half as wide you need **four times** as many questions.

```predict
Q: Version A passes 8 of 12, and version B 9 of 12. What may you tell your team?
- B is better >> One question more. That could easily be luck.
- Both are equally good >> You do not know that either.
+ With twelve questions, no difference can be shown >> The ranges overlap almost completely. If the answer matters, you need more questions.
```

```build
=== task
1. `wilson(passed, n, z)` returns the lower and the upper end, `centre - half` and `centre + half`. At the moment it contains the simple formula.
2. `cases_needed(margin, z)` returns the number of questions, rounded **up** with `math.ceil`.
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

## What you have now

A number together with its uncertainty. If you always show the range next to the result, most arguments about three points end by themselves.

So far, code did the grading. Many answers cannot be judged by code: is this summary good? For that, people use a second model.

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
