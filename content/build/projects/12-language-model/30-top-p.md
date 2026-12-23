---
title: Cut off the long tail
stage: The parts that do the work
file: nucleus.py
gives: Variety without nonsense
prod: The parameter is `top_p`. Change temperature **or** top_p, not both: providers advise this, because their effects mix and nobody can reason about the result.
deep: sampling#The controls | sampling#Small chances, many rounds
---
At 1% each, a hundred silly words together have a real chance. And an answer has 500 tokens, so rare things *will* happen somewhere. [[top-p]] keeps only the most likely tokens that together reach a share `p`, and forgets the rest.

```build
=== task
Keep the most likely words until their probabilities reach `p`, including the one that crosses the line. Rescale what is left so it adds up to 1. Always keep at least one.
=== starter
def top_p(probs: dict[str, float], p: float) -> dict[str, float]:
    kept, total = {}, 0.0
    for word, chance in probs.items():
        kept[word] = chance
    return kept
=== lines
in probs.items() :: The dictionary is in the order of learning, not of likelihood. Sort it, highest first, or you keep random words.
return kept :: After dropping words, the rest adds up to less than 1. Divide by the new total. Forgetting this is a classic bug: the sampler falls off the end now and then.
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
