---
title: Cosine similarity: how close are two meanings?
stage: Make it searchable
file: similarity.py
node: embed
gives: One function that tells you how related two texts are
prod: You'd normally let the database do this, with `<=>` in pgvector or `metric="cosine"` elsewhere. Check whether it gives you *similarity*, where higher is better, or *distance*, where lower is better. If you mix them up, your worst matches come first.
deep: maths-you-use#Vectors: meaning as a list of numbers | embeddings#How it learned what "similar" means | embeddings#Cosine, dot product or distance? | neural-networks#One neuron
repo: similarity.py
try: yes
---
"How many vacation days do I get?" and "Employees receive annual leave." These sentences have hardly a word in common, and still belong together. A search by words would not find the second one. So you need a comparison by meaning.

An [[embedding]] model turns each text into a list of numbers, a **vector**. You can picture it as an arrow. Texts with a similar meaning get arrows that point in similar directions. How similar they are is measured by the [[cosine-similarity]]: 1 for the same direction, 0 for no relation.

```python
from toolkit import embed
from similarity import cosine_similarity

question = embed("How many vacation days do I get?")
print(len(question), "numbers")
for text in ["Employees receive annual leave.", "Report a damaged laptop."]:
    print(round(cosine_similarity(question, embed(text)), 2), "|", text)
```

```output
33 numbers
0.86 | Employees receive annual leave.
0.0 | Report a damaged laptop.
```

## The formula

Multiply the numbers in pairs and add up the results. That is the **dot product**. Then divide by the lengths of both arrows, so that a long text does not win just because it is long:

```python
import math

a, b = [1, 2], [2, 4]
dot = sum(x * y for x, y in zip(a, b))
length_a, length_b = math.sqrt(1 + 4), math.sqrt(4 + 16)
print(dot, round(dot / (length_a * length_b), 2))
```

```output
10 1.0
```

The second arrow is twice as long, but points in the same direction. So the result is 1.

## Two cases in which it goes wrong

**Different lengths.** If somebody uses a new embedding model for new documents, the vectors have different lengths. `zip` stops at the end of the shorter one, and says nothing. You get a number that looks normal and means nothing.

**Only zeros.** An empty text can give a vector of zeros. It has no direction, and dividing by its length means dividing by zero.

```predict
Q: Which of the two cases is the more dangerous one, if nobody has taken care of it?
- Only zeros, because the program crashes >> That is annoying, but you notice it at once.
+ Different lengths, because nothing happens >> The search simply gets worse, and nobody knows why. An error that hides is worse than one that shouts.
- Both are equally bad >> One of them reports itself.
```

```build
=== task
Make `cosine_similarity` safe:

1. Lists of different lengths: raise a `ValueError` that names both lengths.
2. If one of the vectors has the length 0, return `0.0`.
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

## What you have now

A number for "these two texts belong together", which is honest in the difficult cases too. Remember one trap for later: some databases return the **distance**, where a small value is good. If you confuse the two, you get the worst results first.

To compare a question with the chunks, all of them need a vector. With thousands of chunks, that costs time and money.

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

```work Kofi, backend
"The top result has a [[cosine-similarity|cosine]] of 0.39. That's terrible, right?"
- "Yes, anything under 0.5 is a bad match." >> There is no universal good score. Each model has its own range, and some rarely go above 0.5.
+ "Is that similarity or distance? 0.39 distance is our best match." >> Your own run had exactly this: 0.39 for the right chunk, 0.70 and up for the others. Always ask which one.
- "Cosine doesn't matter, only the answer does." >> It decides which chunks the model gets to see at all.
```
