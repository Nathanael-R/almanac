---
title: Top-p: cut off the unlikely words
stage: The parts that do the work
file: nucleus.py
gives: Variety without nonsense
prod: Model APIs call this `top_p`. Most providers suggest changing either `top_p` or `temperature`, and leaving the other alone. If you change both, it's hard to tell which one caused what you're seeing.
deep: sampling#The controls | sampling#Small chances, many rounds
---
Softmax never gives a token a chance of exactly zero. With a vocabulary of 100,000 tokens, that leaves tens of thousands of unsuitable ones with a tiny chance each. For one word that hardly matters. For a long answer it does, because the model takes the risk again with every token:

```python
for tokens in [1, 100, 500]:
    print(tokens, "tokens:", f"{1 - (1 - 0.002) ** tokens:.0%} chance of at least one odd word")
```

```output
1 tokens: 0% chance of at least one odd word
100 tokens: 18% chance of at least one odd word
500 tokens: 63% chance of at least one odd word
```

Here the odd words have a chance of only 0.2% at each step. Over 500 tokens, a slip is more likely than not. And since a model builds on what it has already written, one odd word can derail the rest.

## Keep the best, up to a limit

**[[top-p]]** removes this tail. Sort the words from most to least likely. Keep adding them until their probabilities together reach the limit `p`, for example 0.9. Everything after that is dropped.

| Word | Chance | Sum so far | With p = 0.9 |
|---|---|---|---|
| days | 0.60 | 0.60 | kept |
| weeks | 0.25 | 0.85 | kept |
| hours | 0.10 | 0.95 | kept, it crosses the limit |
| cheese | 0.05 | 1.00 | dropped |

The number of words kept is not fixed. If the model is sure, one or two reach the limit. If it is undecided, many do. That is the advantage over simply keeping the best ten.

## Make it add up to 1 again

After dropping words, the rest adds up to less than 1. Divide each by the new sum:

```python
kept = {"days": 0.60, "weeks": 0.25, "hours": 0.10}
total = sum(kept.values())
print({word: round(chance / total, 3) for word, chance in kept.items()})
```

```output
{'days': 0.632, 'weeks': 0.263, 'hours': 0.105}
```

```predict
Q: With `p = 0.5`, what is kept from `{"cheese": 0.1, "days": 0.6, "weeks": 0.3}`?
- cheese and days, since they come first >> The order in the dictionary says nothing about how likely they are. Sort first.
+ Only days >> It is the most likely word, and with 0.6 it reaches the limit alone.
- days and weeks >> `days` already reaches 0.5, so you stop there.
```

```build
=== task
`top_p(probs, p)` keeps the most likely words until their sum reaches `p`, including the word that crosses the limit. Then it rescales them so that they add up to 1. At least one word is always kept.

The code keeps everything, in no useful order. Sort the words, stop at the limit, and rescale.
=== starter
def top_p(probs: dict[str, float], p: float) -> dict[str, float]:
    kept, total = {}, 0.0
    for word, chance in probs.items():
        kept[word] = chance
    return kept
=== lines
in probs.items() :: This is the order of learning. Sort by probability, highest first, as you did with the unanswered questions.
return kept :: Nothing was dropped and nothing rescaled. Add up the chances in the loop and `break` when the sum reaches `p`. Divide by that sum at the end.
=== check
Drops the tail :: set(top_p({"a": 0.6, "b": 0.3, "c": 0.1}, 0.8)) == {"a", "b"}
Order does not matter :: set(top_p({"c": 0.1, "a": 0.6, "b": 0.3}, 0.5)) == {"a"} :: Sort by chance, highest first.
Adds up to one again :: abs(sum(top_p({"a": 0.6, "b": 0.3, "c": 0.1}, 0.8).values()) - 1) < 1e-9
Never empty :: len(top_p({"a": 0.5, "b": 0.5}, 0.0)) == 1 :: Add the word first, then check whether to stop.
=== hint
Loop over `sorted(probs.items(), key=lambda x: -x[1])`. Add, then `if total >= p: break`. Return `{w: c / total ...}`.
=== solution
def top_p(probs: dict[str, float], p: float) -> dict[str, float]:
    kept, total = {}, 0.0
    for word, chance in sorted(probs.items(), key=lambda x: -x[1]):
        kept[word] = chance
        total += chance
        if total >= p:
            break
    return {w: c / total for w, c in kept.items()}
```

## What you have now

Two ways to steer the choice: temperature changes the proportions, top-p removes the tail. In an API, change only one of them. If you change both, you cannot tell which one caused what you see.

Everything needed to write is ready: predictions, and a careful way to choose. Put them in a loop.

```play Small chances add up
look :: A tiny chance for each word becomes a large one over a long answer.
pick p = 1:1 (off), 0.95:0.95, 0.8:0.8 :: top_p
pick length = 20:20 tokens, 300:300 tokens, 800:800 tokens :: Length of the answer
===
from nucleus import top_p
import view
probs = {"good": 0.70, "fine": 0.15, "okay": 0.10, "odd": 0.03, "wrong": 0.015, "nonsense": 0.005}
kept = top_p(probs, p)
view.bars([(w, kept.get(w, 0), f"{kept.get(w, 0):.1%}", "bad" if w in ("wrong", "nonsense") else "") for w in probs])
risk = 1 - (1 - kept.get("nonsense", 0)) ** length
view.figures([("Chance of at least one nonsense token", f"{risk:.0%}", "bad" if risk > .1 else "good")])
```
