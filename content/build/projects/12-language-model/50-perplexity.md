---
title: Is it a good model?
stage: The parts that do the work
file: perplexity.py
gives: One number for how surprised a model is by real text
prod: Training dashboards track **cross-entropy loss**, which is simply the logarithm of perplexity. When validation loss trends down on held-out text the model has never seen, training is genuinely improving.
deep: maths-you-use#Logs: surprise | machine-learning#Leakage: the silent cheat
---
Reading a few generated sentences gives you a gut feel for a language model, yet gut feel cannot tell you whether yesterday's tweak actually made the model better or just got lucky on three prompts. You need a single repeatable number. The idea is simple: hand the model real text it has never seen, and measure how surprised it is by each word that actually appears.

[[perplexity]] turns that average surprise into something intuitive: the effective number of equally likely choices the model feels it is guessing between at each step. A perplexity of 1 means it predicted every word with 100% certainty; a perplexity of 2 is like flipping a fair coin; a perplexity of 10 means it was as torn as picking among ten candidates. Lower is always better.

```build
=== task
Average `-log(probability)` over all steps, then take `exp` of that. A word the model thought impossible gets the tiny probability `floor` instead of 0.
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
