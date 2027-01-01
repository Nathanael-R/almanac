---
title: Better, or just lucky?
stage: Prove it works
file: compare.py
node: evaluate
gives: You stop shipping changes that only looked better
prod: With 30 examples, a 3% improvement could easily be luck. Work out a confidence interval or use a paired test before you say one prompt is better. Otherwise you can spend weeks chasing noise.
deep: evaluation#Compare properly | maths-you-use#Statistics: is that better, or luck? | evaluation#Common ways to fool yourself
---
The old prompt answers 15 of 20 questions correctly, and the new one 17. So it is better? Perhaps. But toss a coin twenty times, and then twenty times again. The two results will rarely be the same, although it is the same coin. How big must a difference be so that you can believe it?

```play How often does pure luck look like progress?
look :: With no real improvement, how often does the new version still look better?
pick n = 20:20 questions, 100:100, 400:400 :: Your test has
pick gain = 0:No better at all, 5:5 points better, 20:20 points better :: The new version really is
===
import random, view
random.seed(1)
wins = 0
diffs = {}
for _ in range(600):
    a = sum(random.random() < .75 for _ in range(n)) / n
    b = sum(random.random() < .75 + gain / 100 for _ in range(n)) / n
    d = round((b - a) * 20) * 5
    diffs[d] = diffs.get(d, 0) + 1
    wins += b > a
view.bars([(f"{d:+d} points", diffs.get(d, 0), str(diffs.get(d, 0)), "bad" if d < 0 else "") for d in range(-30, 35, 5)], "600 experiments, measured difference", top=max(diffs.values()))
view.say(f"The new version looked better in {wins / 6:.0f}% of them." + (" It is exactly as good as the old one." if gain == 0 else ""))
```

## Look only at the differences

Both versions answer the **same** questions. Most of them are answered correctly by both, or wrongly by both. These say nothing about the difference. Only the questions where the result **changed** are interesting:

```python
old = [True, True, False, False, True]
new = [True, False, True, True, True]
better = sum(1 for a, b in zip(old, new) if b and not a)
worse = sum(1 for a, b in zip(old, new) if a and not b)
print("better:", better, "| worse:", worse, "| sum only:", sum(new) - sum(old))
```

```output
better: 2 | worse: 1 | sum only: 1
```

This is a [[paired-comparison]]. The sum alone says "+1". It hides that something broke at the same time.

## Could it be a coin?

Imagine that the change has no effect at all. Then each changed question got better or worse by pure chance, like heads or tails. How often would a coin give a result at least as one-sided as yours? This probability is called the **p-value**.

`comb(n, i)` counts in how many ways exactly i of n can be heads. There are 2 ** n possibilities in all:

```python
from math import comb

for better, worse in [(2, 0), (4, 1), (6, 0), (10, 0)]:
    n, small = better + worse, min(better, worse)
    p = min(1.0, 2 * sum(comb(n, i) for i in range(small + 1)) / 2 ** n)
    print(f"{better} better, {worse} worse: p = {p:.3f}")
```

```output
2 better, 0 worse: p = 0.500
4 better, 1 worse: p = 0.375
6 better, 0 worse: p = 0.031
10 better, 0 worse: p = 0.002
```

The factor 2 is there because a coin could lean to either side. By an old agreement, a result below 0.05 counts as no longer explained by chance. Two better questions out of two are not enough. A coin does that half of the time.

```predict
Q: The verdict for your new prompt is "not sure". What does that mean?
- The new prompt is worse >> It says nothing of the kind.
+ These questions cannot decide it >> Collect more of them. Or accept that the difference is small, and decide by price or simplicity.
- The calculation went wrong >> "Not sure" is a real result, and often the most honest one.
```

```build
=== task
`compare(old, new)` looks only at the sums. Return `better`, `worse`, `p` and `verdict`:

1. Raise a `ValueError` if the lists have different lengths.
2. Count the questions that got better and those that got worse.
3. Calculate `p` as in the example. If nothing changed, it is 1.0.
4. The verdict is `"not sure"` if `p` is 0.05 or more. Otherwise it is `"ship"` if more got better, and `"stop"` if more got worse.
=== starter
from math import comb

def compare(old: list[bool], new: list[bool]) -> dict:
    better = sum(new) - sum(old)
    return {"better": better, "worse": 0, "p": 1.0, "verdict": "ship" if better > 0 else "stop"}
=== lines
from math import comb :: `comb(n, k)` counts the ways to choose k out of n. It is all the maths you need for coin tosses.
better = sum(new) - sum(old) :: The total hides things. +2 could be two repaired questions, or nine repaired and seven broken. The second one is a different, more dangerous change.
"p": 1.0 :: A **p-value**. "If there were no difference, how often would I see one this large?" Small means luck is a poor explanation. It does not say how *big* the improvement is, or whether it is worth the cost.
"ship" if better > 0 :: This rule ships half of all useless changes. "Not sure" is a real result: collect more questions, or accept that the change is small and decide by price or simplicity.
=== check
Counts both directions :: (lambda r: (r["better"], r["worse"]))(compare([True, False, False], [False, True, True])) == (2, 1) :: Compare position by position with `zip`.
No difference gives p = 1 :: compare([True] * 5, [True] * 5)["p"] == 1.0
Two better out of twenty is not proof :: compare([True] * 15 + [False] * 5, [True] * 17 + [False] * 3)["verdict"] == "not sure"
Ten better, none worse is :: compare([False] * 10, [True] * 10)["verdict"] == "ship"
It can also say stop :: compare([True] * 10, [False] * 10)["verdict"] == "stop"
The number is right :: abs(compare([False] * 6, [True] * 6)["p"] - 0.03125) < 1e-9 :: Two tails: `2 * sum(comb(n, i) for i in range(small + 1)) / 2 ** n`, never above 1.
=== hint
`n = better + worse`, `small = min(better, worse)`. With `n == 0`, p is 1.
=== solution
from math import comb

def compare(old: list[bool], new: list[bool]) -> dict:
    if len(old) != len(new):
        raise ValueError("Both versions must answer the same questions")
    better = sum(1 for a, b in zip(old, new) if b and not a)
    worse = sum(1 for a, b in zip(old, new) if a and not b)
    n, small = better + worse, min(better, worse)
    p = min(1.0, 2 * sum(comb(n, i) for i in range(small + 1)) / 2 ** n) if n else 1.0
    verdict = "not sure" if p >= 0.05 else "ship" if better > worse else "stop"
    return {"better": better, "worse": worse, "p": p, "verdict": verdict}
```

## What you have now

Protection against your own hope. Many "improvements" disappear with this check, and with them the work of putting them into production.

Remember that `p` does not say how **large** the improvement is, or whether it is worth its price. That is a separate question.

So far, facts have been compared as text. What about answers whose meaning is right, but whose words are different?

```work Lena, finance
"The new model is 2 points better and costs three times as much. Yes?"
- "Better is better." >> Two points on how many questions? And for what money?
+ "Is it [[statistical-significance|significant]]? And if so, is it worth it? Let me show the cost per correct answer." >> Two separate questions: is it real, and does it matter.
- "No, too expensive." >> Maybe. If a wrong answer costs $50, two points can pay for everything.
```
