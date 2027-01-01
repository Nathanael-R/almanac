---
title: Learn from preferences: this one rather than that one
stage: The parts that do the work
file: preference.py
gives: A way to teach taste, when no answer is "the" right one
prod: [[dpo]] is a simpler version of how chat models learned to be polite. The pairs come from thumbs up and down, or from people editing drafts. Watch the length of the answers, because people tend to prefer long ones and the model picks that up first.
deep: distillation-and-preferences#Preferences | distillation-and-preferences#Where preference pairs come from
---
How do you write down an example of "friendly, but not too much"? For matters of taste there is not one correct answer. But if you show somebody two answers, they can say at once **which is better**.

Such pairs are easy to collect: thumbs up and down, or a draft and the version that somebody made from it. A method called [[dpo]] turns them into training. Each pair is a push: make the better answer more probable, and the worse one less.

## How strong is the push?

The simple idea would be: push them as far apart as possible. But that never ends. In the end the model writes only the most extreme answers, and then nonsense. So DPO has two brakes.

**First: compare with before.** Only what has changed compared with the original model counts. `better` and `worse` are the log-probabilities now, and `better0` and `worse0` those before:

```python
better, worse, better0, worse0 = -8, -14, -10, -12
now, before = better - worse, better0 - worse0
print("distance now:", now, "| before:", before, "| gained:", now - before)
```

```output
distance now: 6 | before: 2 | gained: 4
```

**Second: a curve that becomes flat.** The more a pair has already been learned, the weaker the push:

```python
import math

for gain in [-2, 0, 2, 5]:
    print(f"gain {gain:2} -> loss {math.log(1 + math.exp(-gain)):.3f}")
```

```output
gain -2 -> loss 2.127
gain  0 -> loss 0.693
gain  2 -> loss 0.127
gain  5 -> loss 0.007
```

At a gain of 0 the loss is 0.693, at 5 it is almost zero. "This pair is learned, go on to the next." The setting `beta` decides how quickly this point is reached.

## What are the pairs really teaching?

```predict
Q: In 80% of your pairs, the better answer is also the longer one. What does the model learn from this?
- To give better answers >> Perhaps too. But what is easier to learn?
+ To write long answers >> Length is the simplest pattern, so it is learned first. People also tend to prefer longer answers. So remove pairs in which one is much longer.
- Nothing, since the pairs contradict each other >> They agree very well, unfortunately about the length.
```

```build
=== task
1. `dpo_loss`: calculate `gain = beta * ((better - worse) - (better0 - worse0))`. The loss is `log(1 + exp(-gain))`. If `gain` is below -500, `exp` would be too large for Python, so return `-gain` there, which is almost the same.
2. `clean_pairs`: leave out pairs with two equal texts, and those in which the better one is more than `longer` times as long as the worse one.
=== starter
import math

def dpo_loss(better: float, worse: float, better0: float, worse0: float, beta: float = 0.1) -> float:
    return worse - better

def clean_pairs(pairs: list[tuple[str, str]], longer: float = 2.0) -> list[tuple[str, str]]:
    return pairs
=== lines
return worse - better :: Never ends: it can always push further apart, until the model writes nonsense. Comparing with the **original** and the sigmoid's flat end say "enough, this pair is learned". Then `beta` sets how far it may move away.
return pairs :: In many collections the preferred answer is simply the longer one. Remove such pairs, or balance them.
=== check
No change, medium loss :: abs(dpo_loss(-10, -12, -10, -12) - math.log(2)) < 1e-9
Better is rewarded :: dpo_loss(-5, -20, -10, -12) < dpo_loss(-10, -12, -10, -12)
Only the change counts :: abs(dpo_loss(-10, -50, -10, -50) - math.log(2)) < 1e-9
Large numbers do not crash :: dpo_loss(-9000, 0, 0, 0, 1.0) > 8000
Cleans the pairs :: clean_pairs([("yes", "yes"), ("a b c d e", "a"), ("Good idea", "Bad idea")]) == [("Good idea", "Bad idea")]
=== hint
`-log(sigmoid(g))` equals `log(1 + exp(-g))`. For very negative `g` that overflows, so there use `-g`.
=== solution
import math

def dpo_loss(better: float, worse: float, better0: float, worse0: float, beta: float = 0.1) -> float:
    gain = beta * ((better - worse) - (better0 - worse0))
    return -gain if gain < -500 else math.log(1 + math.exp(-gain))

def clean_pairs(pairs: list[tuple[str, str]], longer: float = 2.0) -> list[tuple[str, str]]:
    return [(a, b) for a, b in pairs if a != b and len(a) <= longer * len(b)]
```

## What you have now

A way to teach taste. In this way, more or less, chat models learned to be polite and helpful. In the experiment you can see how the push becomes weaker once a pair has been learned.

You can train now, in two ways. Now comes the most uncomfortable question.

```play The push gets weaker
look :: The push should fade once the better answer has won. Which setting fades fast?
pick change = 0:Equal, -50:Behind, 50:Ahead :: The better answer is
pick beta = 10:0.1 (usual), 1:0.01, 50:0.5 :: Beta
===
from preference import dpo_loss
import view, math
xs = list(range(-100, 101, 5))
view.curve([("loss", [dpo_loss(x, 0, 0, 0, beta / 100) for x in xs])], "Loss while the better answer moves ahead", "from far behind to far ahead")
g = beta / 100 * change; view.say(f"At {change:+.0f} the push is {1 / (1 + math.exp(max(-500, min(500, g)))):.0%} of its full strength.")
```
