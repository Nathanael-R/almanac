---
title: Write, one word at a time
stage: The parts that do the work
file: generate.py
gives: The generation loop inside every chatbot
prod: In every model API, `max_tokens` caps this exact loop and `stop_reason` (or `finish_reason`) tells you why it exited. Always check it: if a reply stopped at the token limit, it was cut off mid-thought and any JSON inside it is broken.
deep: sampling#From scores to a token, step by step | model-apis#Every way a reply can end
---
You now have every ingredient of a real text generator: a model that scores what might come next, temperature to sharpen or soften those scores, and `top_p` to trim the weird tail. Putting them into one loop (ask for probabilities, pick a single word, append it, and feed the updated sequence back in) gives you the exact generation loop running inside every chatbot.

Watching this loop work also explains one of the strangest habits of language models. There is no outline hidden backstage and no backspace key: once the model emits a shaky first word, that word becomes part of the prompt for the next step, so the model keeps writing as if it meant to say it all along. That is also why every loop needs clear exits: a stop token, a dead end, or a hard word limit.

```build
=== task
Write until `limit` new words are made, or until `.` is written, or until nothing can follow. Use the temperature on the logs of the probabilities, then `top_p`, then pick with `rng`.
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
