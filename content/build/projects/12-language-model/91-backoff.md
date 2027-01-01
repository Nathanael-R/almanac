---
title: Look back further, with a fallback
stage: The working program
file: backoff.py
gives: Text that follows the last few words, and never gets stuck
prod: Phone keyboards and speech recognition used models like this for about thirty years. You'll meet the same idea in plenty of other systems: when there isn't enough data for the detailed answer, fall back to a simpler one.
deep: machine-learning | sampling
---
With one word of memory you get sentences like "the cat sat on the cat sat on". The obvious improvement is to look at the last **two** or three words. Such a model is called an **n-gram** model, where *n* is the number of words in a group, including the one to predict.

## The problem with longer memory

Longer contexts give better predictions, but most of them never occurred in training:

```python
from corpus import WORDS

for size in [1, 2, 3]:
    seen = {tuple(WORDS[i:i + size]) for i in range(len(WORDS) - size)}
    possible = len(set(WORDS)) ** size
    print(f"contexts of {size} words: {len(seen)} seen, {possible} possible")
```

```output
contexts of 1 words: 21 seen, 21 possible
contexts of 2 words: 42 seen, 441 possible
contexts of 3 words: 61 seen, 9261 possible
```

For a context that was never seen, the model knows nothing at all, and writing stops. (A context is stored as a **tuple**, because lists cannot be dictionary keys.)

## Backoff: ask a simpler question

The solution is to learn **all** the lengths, and to start with the longest. If the model has never seen these words together, drop the first one and try again. At the very end, no word is left, and you simply take how common each word is. This is called **backoff**:

```python
known = {("on", "the"): "mat", ("the",): "cat", (): "the"}

def guess(context):
    while context not in known:
        print("never seen", context)
        context = context[1:]
    return known[context]

print(guess(("on", "the")))
print(guess(("under", "the")))
print(guess(("purple",)))
```

```output
mat
never seen ('under', 'the')
cat
never seen ('purple',)
the
```

## What is in the class

`NGram` collects your work from the last five lessons:

| Method | What it does | New? |
|---|---|---|
| `learn` | counts what follows each context of 0 to `order - 1` words | several sizes |
| `probs` | finds the longest context it knows, and returns probabilities | backoff |
| `compose` | the writing loop | as in lesson 4 |
| `score` | the perplexity of a text | as in lesson 5 |

In `compose`, `:=` stores a value and tests it in the same place. `while (probs := self.probs(words))` means "get the probabilities, and go on as long as there are any".

```predict
Q: You raise the memory from 3 words to 8, with the same small training text. What happens to the perplexity on text the model has not seen?
- It gets much better, more context is always good >> Only if the longer contexts were seen in training, and nearly none were.
+ It hardly improves >> Almost every long context is new, so the model falls back to the short ones anyway. Longer memory needs much more text.
- It becomes 1 >> That might happen on the training text, which it can repeat by heart.
```

```build
=== task
Three lines are wrong. `range(a, b, -1)` counts downwards and stops before `b`.

1. `learn` should count contexts of every size from 0 to `order - 1`, not only the longest.
2. `probs` should try the longest possible context first and then shorter ones, down to size 0.
3. `score` stops with an error at an unknown word. Look the word up with `.get(..., 0)` and use at least `floor`, as in lesson 5. Give `probs` only the last `order - 1` words.
=== starter
import math
from collections import Counter, defaultdict
from nucleus import top_p
from softmax import softmax

class NGram:
    def __init__(self, order: int = 3):
        self.order, self.counts = order, defaultdict(Counter)

    def learn(self, words: list[str]) -> "NGram":
        for size in [self.order - 1]:
            for i in range(size, len(words)):
                self.counts[tuple(words[i - size:i])][words[i]] += 1
        return self

    def probs(self, context: list[str]) -> dict[str, float]:
        for size in [min(self.order - 1, len(context))]:
            seen = self.counts.get(tuple(context[len(context) - size:]))
            if seen:
                total = sum(seen.values())
                return {w: n / total for w, n in seen.items()}
        return {}

    def compose(self, start: list[str], limit: int, temperature: float, p: float, rng) -> str:
        words = list(start)
        while len(words) < limit and (probs := self.probs(words)):
            options = list(probs)
            chances = softmax([math.log(probs[w]) for w in options], temperature)
            kept = top_p(dict(zip(options, chances)), p)
            words.append(rng.choices(list(kept), list(kept.values()))[0])
            if words[-1] == ".":
                break
        return " ".join(words)

    def score(self, words: list[str], floor: float = 1e-4) -> float:
        surprise = [-math.log(self.probs(words[:i])[words[i]]) for i in range(len(words))]
        return math.exp(sum(surprise) / max(1, len(surprise)))
=== lines
for size in [self.order - 1]: :: Only the longest context is learned, so there is nothing to fall back to.
for size in [min(self.order - 1, len(context))]: :: This tries once and gives up. Go on with smaller sizes, down to 0.
self.probs(words[:i])[words[i]] :: One word it has never seen, and the program stops. Use `.get` and the floor.
=== check
Uses the longest context :: _m().probs(["dog", "sat", "on", "the"]) == {"rug": 1.0}
Falls back when it is new :: "sat" in _m().probs(["zebra", "cat"])
Falls back to nothing at all :: abs(sum(_m().probs(["zebra"]).values()) - 1) < 1e-9
Writes until the full stop :: _text().endswith(".") and len(_text().split()) <= 14
Knows its own text better than nonsense :: _own().score(WORDS) < 4 < 20 < _own().score("rug zebra mat the on".split())
Order 1 ignores the context :: NGram(1).learn(WORDS).probs(["the"]) == NGram(1).learn(WORDS).probs([])
=== helpers
import random
from corpus import WORDS
def _m(): return NGram(5).learn(["the", "dog", "sat", "on", "the", "rug", "."] + ["the", "cat", "sat", "on", "the", "mat", "."])
def _own(): return NGram(3).learn(WORDS)
def _text(): return NGram(3).learn(WORDS).compose(["the"], 14, 1.0, 0.9, random.Random(1))
=== hint
The key of a context is a tuple: `tuple(words[i - size:i])`. The empty tuple is the context of size 0.
=== solution
import math
from collections import Counter, defaultdict
from nucleus import top_p
from softmax import softmax

class NGram:
    def __init__(self, order: int = 3):
        self.order, self.counts = order, defaultdict(Counter)

    def learn(self, words: list[str]) -> "NGram":
        for size in range(self.order):
            for i in range(size, len(words)):
                self.counts[tuple(words[i - size:i])][words[i]] += 1
        return self

    def probs(self, context: list[str]) -> dict[str, float]:
        for size in range(min(self.order - 1, len(context)), -1, -1):
            seen = self.counts.get(tuple(context[len(context) - size:]))
            if seen:
                total = sum(seen.values())
                return {w: n / total for w, n in seen.items()}
        return {}

    def compose(self, start: list[str], limit: int, temperature: float, p: float, rng) -> str:
        words = list(start)
        while len(words) < limit and (probs := self.probs(words)):
            options = list(probs)
            chances = softmax([math.log(probs[w]) for w in options], temperature)
            kept = top_p(dict(zip(options, chances)), p)
            words.append(rng.choices(list(kept), list(kept.values()))[0])
            if words[-1] == ".":
                break
        return " ".join(words)

    def score(self, words: list[str], floor: float = 1e-4) -> float:
        surprise = [-math.log(max(self.probs(words[max(0, i - self.order + 1):i]).get(words[i], 0), floor)) for i in range(len(words))]
        return math.exp(sum(surprise) / max(1, len(surprise)))
```

## What you have now

A clearly better writer, and a principle you will use often: if there is not enough data for the precise answer, fall back to a simpler one that you do have.

Counting ends here, though. Even a whole library does not contain most five-word groups. Neural networks solve this differently: they learn that *cat* and *dog* are similar, so what they learned about one helps with the other. That is where [[attention]] comes in, in a later project.

First, make this model usable for texts of your own.

```play How much context helps?
look :: Longer memory writes better text, but watch the score on text it has not seen. When does more context stop helping?
pick order = 1:No context, 2:One word, 3:Two words, 5:Four words :: The model looks back at
===
import random, view
from corpus import WORDS
from backoff import NGram
cut = len(WORDS) * 3 // 4
m = NGram(order).learn(WORDS[:cut])
for s in (1, 2, 3): view.message(f"Text {s}", m.compose(["the"], 14, 1.0, 0.95, random.Random(s)))
view.figures([["Score on its own text", f"{m.score(WORDS[:cut]):.1f}", ""], ["Score on new text", f"{m.score(WORDS[cut:]):.1f}", ""]])
```
