---
title: Perplexity: measure how good the model is
stage: The parts that do the work
file: perplexity.py
gives: One number for how surprised a model is by real text
prod: Training dashboards usually show **cross-entropy loss**, which is the logarithm of perplexity. Look at the validation loss. If it keeps going down on text the model hasn't seen, training is working.
deep: maths-you-use#Logs: surprise | machine-learning#Leakage: the silent cheat
---
You change something in your model. Is it better now? Reading a few sentences will not tell you, because you might just have been lucky. You need a number that you can compare.

## A good model is rarely surprised

Take real text and go through it word by word. At each step, ask the model how likely it thought the word that really came. A good model gave it a high probability.

Turn that into **surprise** with `-log(probability)`:

```python
import math

for chance in [1.0, 0.5, 0.1, 0.001]:
    print(chance, round(0 - math.log(chance), 2))
```

```output
1.0 0.0
0.5 0.69
0.1 2.3
0.001 6.91
```

Something certain is no surprise at all. The less likely it was, the larger the number.

## From surprise to perplexity

Average the surprise over all words, so that long and short texts can be compared. Then take `math.exp` of the average. The result is the [[perplexity]]:

```python
import math

for chances in [[1.0, 1.0], [0.5, 0.5], [0.1, 0.1]]:
    average = sum(-math.log(c) for c in chances) / len(chances)
    print(chances, "->", round(math.exp(average), 2))
```

```output
[1.0, 1.0] -> 1.0
[0.5, 0.5] -> 2.0
[0.1, 0.1] -> 10.0
```

You can read it as a number of choices. A perplexity of 2 means that the model was as unsure as between two equally likely words. At 10 it was as unsure as between ten. Lower is better, and 1 is perfect.

## A word it never expected

If the model gave a word the probability 0, then `log(0)` is an error, and one unknown word would ruin the measurement. So any probability below a small value, the **floor**, is raised to it. That is a simple form of **smoothing**.

```predict
Q: Which text should you use to measure the model?
- The text it learned from >> It has seen those word pairs, so it looks better than it is.
+ A text it has never seen >> Only this shows how it will do on something new. You will meet this rule in every project about quality.
- It makes no difference >> Compare the two in the demo below the exercise. The gap is large.
```

```build
=== task
`perplexity(model, words, floor)` returns the perplexity of a text.

1. `next_probs(model, a)` may not contain the word `b`. Use 0 in that case, and raise every probability to at least `floor` with `max`.
2. Return `math.exp` of the **average** surprise, not the sum.
=== starter
import math
from counts import next_probs

def perplexity(model, words: list[str], floor: float = 0.001) -> float:
    surprise = [-math.log(next_probs(model, a)[b]) for a, b in zip(words, words[1:])]
    return sum(surprise)
=== lines
-math.log( :: Certain (1.0) gives 0. Unlikely gives a large number. `log(0)` crashes, and one missing word would make the whole text infinitely surprising. The floor is called **smoothing**.
return sum(surprise) :: A longer text would always look worse. Average first, then `math.exp` turns it back into "number of choices".
=== check
Perfect prediction gives 1 :: abs(perplexity(_sure(), ["a", "b", "a", "b"]) - 1) < 1e-9
A coin toss gives 2 :: abs(perplexity(_coin(), ["a", "b"]) - 2) < 1e-9 :: `math.exp(average)`
Length does not matter :: abs(perplexity(_coin(), ["a", "b"] ) - perplexity(_coin(), ["a", "a", "a", "b"])) < 1e-9
Unknown words do not crash :: perplexity(_sure(), ["a", "zebra"]) > 100 :: `.get(b, 0)` and `max(..., floor)`
=== helpers
from collections import Counter
def _sure(): return {"a": Counter({"b": 1}), "b": Counter({"a": 1})}
def _coin(): return {"a": Counter({"a": 1, "b": 1})}
=== hint
`chance = max(next_probs(model, a).get(b, 0), floor)`
=== solution
import math
from counts import next_probs

def perplexity(model, words: list[str], floor: float = 0.001) -> float:
    surprise = [-math.log(max(next_probs(model, a).get(b, 0), floor)) for a, b in zip(words, words[1:])]
    return math.exp(sum(surprise) / len(surprise))
```

## What you have now

A number you can trust more than your impression. When you see a chart of a training run, it usually shows the **[[loss]]**. That is the average surprise, before `exp`, so you already know how to read it: lower is better, and what counts is the value on text the model has not seen.

You can build a model, use it and measure it. Now improve it, and let the number tell you whether you succeeded.

```play Seen and unseen text
look :: Compare the two numbers. The gap is what it learned by heart.
pick share = 20:A little, 70:Most of it, 100:All of it :: Text used for learning
===
from counts import learn
from perplexity import perplexity
from corpus import WORDS
import view
cut = len(WORDS) * share // 100
seen, unseen = WORDS[:cut], WORDS[cut:]
m = learn(seen)
rows = [("Text it learned from", perplexity(m, seen), "good")]
if len(unseen) > 1: rows.append(("New text", perplexity(m, unseen), "bad"))
view.figures([(n, f"{v:.1f}", t) for n, v, t in rows])
view.say("Only the second number counts. A model can memorise what it has seen." if len(unseen) > 1 else "Nothing was held back, so you cannot know how good it is.")
```
