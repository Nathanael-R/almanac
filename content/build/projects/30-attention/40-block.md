---
title: Positions, residuals and the transformer block
stage: The parts that do the work
file: block.py
gives: One complete transformer layer
prod: A model stacks this block 30 to 100 times, and that's the number of "layers" in a model card. Most of the parameters are in the feed-forward part, which surprises people who expect them to be in attention.
deep: transformers#The whole block | transformers#Order must be added
---
Attention compares every word with every word and mixes the values. Nowhere does it say who stands where. For attention alone, "dog bites man" and "man bites dog" contain the same words, so they are the same. This lesson repairs that, and then builds the complete block that all these models are made of.

## Give every position its own pattern

The solution is simple. Before the first layer, a pattern that depends on the position is added to each vector. This is a **positional encoding**. Waves work well, because every position gets a different combination:

```python
import math

width = 4
for position in range(3):
    print(position, [round(math.sin(position / 100 ** (i / width)), 2) for i in range(width)])
```

```output
0 [0.0, 0.0, 0.0, 0.0]
1 [0.84, 0.31, 0.1, 0.03]
2 [0.91, 0.59, 0.2, 0.06]
```

Now the same word has a different vector at position 0 and at position 2.

## The block

A transformer block consists of two steps:

1. **Attention**: the words exchange information.
2. **Feed-forward**: a small network works on each word by itself. You know it from **Neural network**.

Two ideas make it possible to stack many of them.

**Normalise first.** Over many layers, numbers can grow or shrink until nothing works. So before each step, every vector is brought to mean 0 and a spread of 1:

```python
import math

v = [2.0, 4.0, 6.0]
mean = sum(v) / len(v)
spread = math.sqrt(sum((x - mean) ** 2 for x in v) / len(v))
print([round((x - mean) / spread, 2) for x in v])
```

```output
[-1.22, 0.0, 1.22]
```

**Add, do not replace.** The result of each step is **added to** its input:

`x = x + attention(normalise(x))`
`x = x + feed(normalise(x))`

This is a **residual connection**. A layer does not have to pass on everything it was given. It only adds a small correction, and if it has nothing to say, it adds zero. Without this, models with 80 layers could not be trained.

```predict
Q: The attention and the network of a block return only zeros. What comes out of the block?
- Only zeros >> That would be the case if the results replaced the input. They are added to it.
+ Exactly what went in >> x + 0 + 0 = x. An untrained layer does no harm, and training can slowly add something useful.
- An error >> Zeros are ordinary numbers.
```

```build
=== task
1. `add_positions` should add `sin(p / 100 ** (i / width))` to number `i` of the word at position `p`.
2. `block` should do both steps with residuals. `mixed` already contains the result of the attention. Add it to `vectors`. Then add `feed(normalise(v))` to each vector `v` of that result.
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

## What you have now

A complete transformer block. A large model is a stack of 30 to 100 of these, and that number is what a data sheet calls "layers". Most of the numbers in it belong to the feed-forward part, not to the attention, which surprises many people.

The calculation is right. When the model writes, though, it does the same work again and again.
