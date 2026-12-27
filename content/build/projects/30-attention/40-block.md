---
title: Order, and the whole block
stage: The parts that do the work
file: block.py
gives: One complete transformer layer
prod: A model stacks this block 30 to 100 times, and that's the number of "layers" in a model card. Most of the parameters are in the feed-forward part, which surprises people who expect them to be in attention.
deep: transformers#The whole block | transformers#Order must be added
---
Attention has a hole: shuffle the words and every word gets the same mix. *Dog bites man* equals *man bites dog*. So each position adds its own pattern to the vector, a **positional encoding**.

Then the block: attention, then a small network per word, each **added to** its input instead of replacing it. That addition is a **residual connection**, and it is what lets 80 layers be trained at all.

```build
=== task
`add_positions` adds `sin(position / 100**(i / width))` to number `i`. `block` does: `x + attention(normalise(x))`, then `x + feed(normalise(x))` for each word. `normalise` gives a vector mean 0 and size 1.
=== starter
import math

def add_positions(vectors: list[list[float]]) -> list[list[float]]:
    return vectors

def normalise(v: list[float]) -> list[float]:
    mean = sum(v) / len(v)
    spread = math.sqrt(sum((x - mean) ** 2 for x in v) / len(v))
    return [(x - mean) / (spread + 1e-6) for x in v]

def block(vectors, attention, feed):
    mixed = attention([normalise(v) for v in vectors])
    return [feed(m) for m in mixed]
=== lines
return vectors :: Without this step the model reads a bag of words. Modern models rotate queries and keys instead (**RoPE**), but the purpose is the same: make position 3 look different from position 7.
spread + 1e-6 :: Layer after layer, numbers would grow or shrink until nothing works. Normalising keeps them in range. The tiny number prevents dividing by zero.
return [feed(m) for m in mixed] :: The input is lost here. With residuals each layer only has to add a small correction, and a layer with nothing to say can add zero.
=== check
Position changes the vector :: add_positions([[1.0, 1.0], [1.0, 1.0]])[0] != add_positions([[1.0, 1.0], [1.0, 1.0]])[1]
First position adds sin(0) :: add_positions([[1.0, 2.0]]) == [[1.0, 2.0]]
A silent layer changes nothing :: block([[1.0, 2.0], [3.0, 5.0]], _zero, lambda v: [0.0] * len(v)) == [[1.0, 2.0], [3.0, 5.0]]
Both parts are added :: block([[1.0, 3.0]], lambda xs: [[10.0, 10.0]], lambda v: [1.0, 1.0]) == [[12.0, 14.0]]
=== helpers
def _zero(xs): return [[0.0] * len(x) for x in xs]
=== hint
`x = [[a + b for a, b in zip(v, m)] for v, m in zip(vectors, attention([...]))]`, then the same with `feed(normalise(v))`.
=== solution
import math

def add_positions(vectors: list[list[float]]) -> list[list[float]]:
    width = len(vectors[0])
    return [[x + math.sin(p / 100 ** (i / width)) for i, x in enumerate(v)] for p, v in enumerate(vectors)]

def normalise(v: list[float]) -> list[float]:
    mean = sum(v) / len(v)
    spread = math.sqrt(sum((x - mean) ** 2 for x in v) / len(v))
    return [(x - mean) / (spread + 1e-6) for x in v]

def block(vectors, attention, feed):
    mixed = attention([normalise(v) for v in vectors])
    x = [[a + b for a, b in zip(v, m)] for v, m in zip(vectors, mixed)]
    return [[a + b for a, b in zip(v, feed(normalise(v)))] for v in x]
```
