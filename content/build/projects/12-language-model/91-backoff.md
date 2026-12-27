---
title: Remember more than one word
stage: The working program
file: backoff.py
gives: Text that follows the last few words, and never gets stuck
prod: Phone keyboards and speech recognition used models like this for about thirty years. You'll meet the same idea in plenty of other systems: when there isn't enough data for the detailed answer, fall back to a simpler one.
deep: machine-learning | sampling
---
One word of context gives "the cat sat on the cat sat on". With three words the text gets better, but most three-word groups never appeared in training. Then the model knows nothing at all.

**Backoff** solves it: try the longest context. Never seen? Drop its first word and try again, down to no context.

```build
=== task
`learn` counts what follows every context of 0 to `order - 1` words. `probs(context)` uses the longest context it knows. `compose` writes with your `softmax` and `top_p`, up to `limit` words or a `.`. `score` gives the [[perplexity]] of a text: `exp` of the average surprise.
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
for size in [self.order - 1]: :: Learns only the longest context, so there is nothing to fall back to.
for size in [min(self.order - 1, len(context))]: :: Tries once and gives up. Go on with shorter contexts.
self.probs(words[:i])[words[i]] :: One word it has never seen, and the program stops. Give unknown words a tiny chance instead.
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
