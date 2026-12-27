---
title: Better, or just lucky?
stage: Prove it works
file: compare.py
node: evaluate
gives: You stop shipping changes that only looked better
prod: Serious teams compare prompts or models with confidence intervals or paired statistical tests, never two raw averages on 30 examples. Shipping a "3% win" without checking sample variance burns weeks chasing random noise and occasionally ships a real regression disguised as an improvement.
deep: evaluation#Compare properly | maths-you-use#Statistics: is that better, or luck? | evaluation#Common ways to fool yourself
---
The new prompt answers 17 of 20 questions correctly. The old one got 15. Do you ship it? Toss two fair coins twenty times and you get such a difference all the time.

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

The cure is to compare question by question. Both versions answer the **same** questions, so only the ones where they differ say anything. This is a [[paired-comparison|paired comparison]].

```build
=== task
Compare two lists of True/False. Return `better`, `worse`, and `p`: the chance that a coin would split the differing questions at least this unevenly, in either direction. `verdict` is `"ship"` if `p < 0.05` and more got better, `"stop"` if `p < 0.05` and more got worse, otherwise `"not sure"`.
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

```work Lena, finance
"The new model is 2 points better and costs three times as much. Yes?"
- "Better is better." >> Two points on how many questions? And for what money?
+ "Is it [[statistical-significance|significant]]? And if so, is it worth it? Let me show the cost per correct answer." >> Two separate questions: is it real, and does it matter.
- "No, too expensive." >> Maybe. If a wrong answer costs $50, two points can pay for everything.
```
