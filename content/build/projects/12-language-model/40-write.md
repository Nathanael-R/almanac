---
title: Write text one word at a time
stage: The parts that do the work
file: generate.py
gives: The generation loop inside every chatbot
prod: `max_tokens` in a model API is the limit on this loop, and `stop_reason` (or `finish_reason`) tells you why it ended. Check it before you use the reply. If it ran out of tokens, the text stops halfway and any JSON in it is broken.
deep: sampling#From scores to a token, step by step | model-apis#Every way a reply can end
---
You have a model that says what may come next, and two functions that prepare the choice. Writing text means using them again and again:

1. Ask the model what can follow the **last** word.
2. Apply temperature and top-p.
3. Pick one word by chance, and add it to the text.
4. Start again at 1, with the longer text.

Every chatbot works like this. That explains a strange habit. A model has no plan, and it can't delete anything. If the first words of an answer are wrong, they are part of the text now, and the model goes on as if it had meant them.

## Picking by chance

`rng.choices` picks from a list, and the weights say how likely each item is. `rng` is a **random generator**. If you start it with the same number, the seed, it makes the same "random" choices again, which is very useful for tests:

```python
import random

rng = random.Random(3)
print(rng.choices(["days", "weeks"], [0.7, 0.3], k=10))
print(random.Random(3).choices(["days", "weeks"], [0.7, 0.3], k=3))
```

```output
['days', 'days', 'days', 'days', 'days', 'days', 'days', 'weeks', 'days', 'days']
['days', 'days', 'days']
```

It always returns a list, so for a single word you take item `[0]`.

## From probabilities back to scores

Your `softmax` expects scores, but the counting model gives probabilities. The logarithm `math.log` undoes `exp`, so it turns a probability back into a score. With temperature 1, you get exactly what you started with:

```python
import math
from softmax import softmax

probs = [0.75, 0.25]
scores = [math.log(p) for p in probs]
print([round(p, 2) for p in softmax(scores, 1)])
print([round(p, 2) for p in softmax(scores, 0.5)])
```

```output
[0.75, 0.25]
[0.9, 0.1]
```

## Every loop needs an end

There are three reasons to stop: the text is complete (here, the model wrote a full stop), nothing can follow, or a limit is reached. Real APIs have the same three. `max_tokens` is the limit, and a field such as `stop_reason` tells you which one applied.

```predict
Q: Someone calls `next_probs` once, before the loop, and uses the result in every round. What does the text look like?
- The same as before, only faster >> The last word changes in every round, so the possible next words change too.
+ Every word is chosen as if it followed the first one >> The model never sees what it has written. This is also why output is slow and expensive: one full pass through the model for each token.
- It stops after one word >> The loop goes on, but with the wrong probabilities.
```

```build
=== task
`write(model, start, limit, temperature, p, rng)` returns the finished text. At the moment it adds a single word, always the most likely one. Turn it into a loop that makes at most `limit` new words. In each round:

1. Ask for the probabilities after the last word. If there are none, stop.
2. Put the words into a list `options`, and turn their probabilities into scores with `math.log`. Apply `softmax` with the temperature.
3. Join words and chances into a dictionary with `dict(zip(...))`, and apply `top_p`.
4. Pick one with `rng.choices`, and add it. If it is `.`, stop.
=== starter
import math
from counts import next_probs
from softmax import softmax
from nucleus import top_p

def write(model, start: list[str], limit: int, temperature: float, p: float, rng) -> str:
    words = list(start)
    probs = next_probs(model, words[-1])
    if probs:
        words.append(max(probs, key=probs.get))
    return " ".join(words)
=== lines
words = list(start) :: A copy. Without `list(...)` you would change the caller's list, and the second call would start where the first one ended.
probs = next_probs :: This must happen **every round**, because the last word changes. It is also why output is slow and expensive: one full pass through the model per token.
max(probs :: Always taking the best is called **greedy** decoding. Try it: small models get stuck in a circle. `rng.choices(list_of_words, weights)[0]` picks by chance.
=== check
Respects the limit :: len(write(_loop(), ["a"], 5, 1, 1, _rng()).split()) == 6
Stops at a full stop :: write(_end(), ["go"], 50, 1, 1, _rng()) == "go home ."
Stops when nothing follows :: write(_loop(), ["zebra"], 5, 1, 1, _rng()) == "zebra"
Zero always gives the same :: len({write(_two(), ["a"], 1, 0, 1, _rng(i)) for i in range(20)}) == 1
Warm gives variety :: len({write(_two(), ["a"], 1, 1, 1, _rng(i)) for i in range(20)}) == 2
=== helpers
import random
from collections import Counter
def _rng(seed=1): return random.Random(seed)
def _loop(): return {"a": Counter({"b": 1}), "b": Counter({"a": 1})}
def _end(): return {"go": Counter({"home": 1}), "home": Counter({".": 1}), ".": Counter({"go": 1})}
def _two(): return {"a": Counter({"b": 3, "c": 2})}
=== hint
Inside `for _ in range(limit)`: `options = list(probs)`, `chances = softmax([math.log(probs[w]) for w in options], temperature)`, `kept = top_p(dict(zip(options, chances)), p)`, then choose. Break after `.`.
=== solution
import math
from counts import next_probs
from softmax import softmax
from nucleus import top_p

def write(model, start: list[str], limit: int, temperature: float, p: float, rng) -> str:
    words = list(start)
    for _ in range(limit):
        probs = next_probs(model, words[-1])
        if not probs:
            break
        options = list(probs)
        chances = softmax([math.log(probs[w]) for w in options], temperature)
        kept = top_p(dict(zip(options, chances)), p)
        words.append(rng.choices(list(kept), list(kept.values()))[0])
        if words[-1] == ".":
            break
    return " ".join(words)
```

## What you have now

A program that writes. Its sentences are often odd, because it remembers only one word. But the loop is the real one, and a large model would fit into the same place.

When you play with the settings, you form an opinion about what is "better". The next lesson replaces that opinion with a measurement.

```play Five tries at the same start
look :: Find the point where it stops repeating itself, and the point where it stops making sense.
pick temperature = 0:0, 0.7:0.7, 1:1, 2:2 :: Temperature
===
from counts import learn
from generate import write
from corpus import WORDS
import view, random
view.chunks([write(learn(WORDS), ["the", "dog"], 10, temperature, 1.0, random.Random(i)) for i in range(5)])
```
