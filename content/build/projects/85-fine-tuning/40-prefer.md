---
title: This one rather than that one
stage: The parts that do the work
file: preference.py
gives: A way to teach taste, when no answer is "the" right one
prod: [[dpo]] is a simpler version of how chat models learned to be polite. The pairs come from thumbs up and down, or from people editing drafts. Watch the length of the answers, because people tend to prefer long ones and the model picks that up first.
deep: distillation-and-preferences#Preferences | distillation-and-preferences#Where preference pairs come from
---
Some things cannot be shown with one correct answer: friendliness, brevity, when to ask back. But people can easily say **which of two is better**. DPO turns each such pair into a push: make the better one more probable and the worse one less, compared with how the model was **before**.

```build
=== task
The four inputs are log-probabilities: of the better and the worse answer, from the model in training and from the frozen original. `gain = beta * ((better - worse) - (better0 - worse0))`. The [[loss]] is `-log(sigmoid(gain))`. `clean_pairs` drops pairs with equal texts, and those where the better one is more than `longer` times as long.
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
