---
title: Measure how close two meanings are
stage: Make it searchable
file: similarity.py
node: embed
gives: One function that tells you how related two texts are
prod: In production you rarely compute cosine by hand: you rely on `<=>` in pgvector or `metric="cosine"` in a vector database. Still, always check whether your store returns *similarity* (higher is closer) or *distance* (lower is closer), because flipping them ranks your worst matches first.
deep: maths-you-use#Vectors: meaning as a list of numbers | embeddings#How it learned what "similar" means | embeddings#Cosine, dot product or distance? | neural-networks#One neuron
repo: similarity.py
try: yes
---
An [[embedding]] turns a sentence into a long list of numbers (a point or arrow in space) so that "How many vacation days do I get?" and "Employees receive annual leave." land close together even though they share almost no words. To rank search results, we need a precise way to measure that closeness, which is [[cosine-similarity]]: the angle between two arrows, ignoring how long each passage happens to be.

The math itself is only four lines, yet two quiet edge cases trip up real pipelines. If someone embeds new files with a different model, Python's `zip` happily truncates the longer vector and returns a plausible garbage score; and an all-zero vector crashes the whole search with a divide-by-zero error unless you guard against it first.

```play Compare two sentences
text a = How many vacation days do I get? :: First text
text b = Employees receive annual leave. :: Second text
===
from similarity import cosine_similarity
from toolkit import embed
import view, math
s = cosine_similarity(embed(a), embed(b))
view.figures([("Cosine similarity", f"{s:.2f}"), ("Cosine distance", f"{1 - s:.2f}")])
r = math.acos(max(-1, min(1, s)))
view.vectors([["first", 1, 0], ["second", math.cos(r), math.sin(r)]])
view.say("The arrows point almost the same way." if s > .7 else "Related, not the same." if s > .3 else "These two have little to do with each other.")
```

```build
=== task
Make your function safe. Lists of different length raise `ValueError`. A list of only zeros has no direction, so return `0.0` instead of dividing by zero.
=== starter
import math

def cosine_similarity(a: list[float], b: list[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b))
    size_a = math.sqrt(sum(x * x for x in a))
    size_b = math.sqrt(sum(y * y for y in b))
    return dot / (size_a * size_b)
=== lines
dot = :: The **dot product**: multiply matching numbers, add them up. It is large when both lists are high in the same places. Every neural network is mostly this one line, repeated billions of times.
zip(a, b) :: `zip` stops at the shorter list and says nothing. Compare a 1,536-number vector with a 3,072-number one and you get a plausible, meaningless score. That happens when somebody changes the embedding model for new documents only.
size_a = :: The length of the arrow (Pythagoras, in 1,536 dimensions). Dividing by it means a long text does not beat a short one just for being long.
return dot / :: 1 is the same direction, 0 is unrelated. pgvector gives you **cosine distance**, which is `1 - similarity`, so there *lower* is better. Mixing the two up sorts your worst results first.
=== check
Same direction gives 1 :: abs(cosine_similarity([1, 2], [2, 4]) - 1) < 1e-9
Right angle gives 0 :: cosine_similarity([1, 0], [0, 1]) == 0
All zeros gives 0.0 :: cosine_similarity([0, 0], [1, 1]) == 0.0 :: Check the sizes before dividing.
Different lengths raise ValueError :: _raises() :: `if len(a) != len(b): raise ValueError(...)`, before anything else.
=== helpers
def _raises():
    try:
        cosine_similarity([1, 2], [1, 2, 3])
    except ValueError:
        return True
    return False
=== hint
Two guards. One at the top for the lengths, one just before the last line for `size_a == 0 or size_b == 0`.
=== solution
import math

def cosine_similarity(a: list[float], b: list[float]) -> float:
    if len(a) != len(b):
        raise ValueError(f"Different vector sizes: {len(a)} and {len(b)}. Were they made by the same model?")
    dot = sum(x * y for x, y in zip(a, b))
    size_a = math.sqrt(sum(x * x for x in a))
    size_b = math.sqrt(sum(y * y for y in b))
    if size_a == 0 or size_b == 0:
        return 0.0
    return dot / (size_a * size_b)
```

```work Kofi, backend
"The top result has a [[cosine-similarity|cosine]] of 0.39. That's terrible, right?"
- "Yes, anything under 0.5 is a bad match." >> There is no universal good score. Each model has its own range, and some rarely go above 0.5.
+ "Is that similarity or distance? 0.39 distance is our best match." >> Your own run had exactly this: 0.39 for the right chunk, 0.70 and up for the others. Always ask which one.
- "Cosine doesn't matter, only the answer does." >> It decides which chunks the model gets to see at all.
```
