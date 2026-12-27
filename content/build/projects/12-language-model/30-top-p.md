---
title: Cut off the long tail
stage: The parts that do the work
file: nucleus.py
gives: Variety without nonsense
prod: Model APIs expose this dial as `top_p`. Providers generally recommend tuning either `temperature` or `top_p` (not both at once) because combining them bends the same distribution twice and makes behaviour hard to predict.
deep: sampling#The controls | sampling#Small chances, many rounds
---
Even when a model is confident, softmax never gives any token a probability of exactly zero. A vocabulary of 100,000 tokens leaves tens of thousands of completely irrelevant words sitting in the long tail with tiny slivers of chance. Over a single word, a 0.05% chance of nonsense feels harmless; over a 500-token reply, you roll that die 500 times and eventually land on a bizarre word that derails the whole sentence.

[[top-p]] (also called nucleus sampling) trims that tail cleanly. You sort the candidate words from most to least likely, keep just enough of them for their probabilities to reach a threshold `p` (say 0.9), and throw the rest away. Then you rescale the survivors so they add up to 1 again, keeping variety where the model is genuinely torn, while shutting the door on random junk.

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
