---
title: A complete GPT, from words to the next word
stage: The working program
file: tinygpt.py
gives: A complete GPT that you can read from top to bottom
prod: Andrej Karpathy's nanoGPT looks a lot like this, and so do today's open models. They handle positions and normalising a bit differently and have more layers, but you'll recognise most of the code.
deep: transformers | inference
---
You have attention, heads, positions, blocks and a cache. This lesson puts them into one class of about sixty lines, and the result is a complete GPT.

## The path of a text through the model

| Step | In the code |
|---|---|
| 1. Every word has a number. Look up its vector in a table | `self.table[i]` |
| 2. Add the positions | `add_positions` |
| 3. Run through all layers | `block(x, layer.attention, layer.feed)` |
| 4. Compare the vector of the **last** word with every word of the vocabulary | `_scores` |
| 5. The highest score is the next word | `scores.index(max(scores))` |

The scores in step 4 are called [[logits]]. Why the last word? Because of the mask, it is the only one that has seen the whole text.

Step 5 is easy to try alone:

```python
words = ["cat", "slept", "the"]
scores = [0.2, 1.7, -0.4]
print(scores.index(max(scores)), words[scores.index(max(scores))])
```

```output
1 slept
```

## Slow and fast

`write_slowly` sends the whole text through the model for each new word. `write` uses `step`, with a cache for **each layer**. There, two things have to be right:

- **The position.** The new word is word number `p`, not number 0.
- **The memory.** Each layer needs its own, and it must be the **same** one at every step. If you create a new one each time, the model forgets the text.

The second mistake looks like this in a simple example:

```python
def remember(word, memory):
    memory.append(word)
    return len(memory)

kept = []
print([remember(w, kept) for w in "abc"])
print([remember(w, []) for w in "abc"])
```

```output
[1, 2, 3]
[1, 1, 1]
```

```predict
Q: The model is untrained, and all its tables are random. What does it write?
- An error, it cannot work yet >> The calculation works with any numbers.
+ Words without sense, but always the same ones for the same start >> It takes the highest score each time, so there is no chance involved. Only training would give the numbers a meaning.
- Good sentences, only slowly >> The structure alone knows nothing about language.
```

```build
=== task
Three lines are wrong:

1. In `_scores`, use the vector of the **last** word.
2. In `_step`, take the position pattern for position `p`. Make a list of `p + 1` empty vectors, add positions, and take the one at `p`.
3. In `_step`, use the memories that were passed in, not new empty ones.
=== starter
from block import add_positions, block, normalise
from layer import MultiHead, matmul, random_matrix

class Layer:
    def __init__(self, width: int, heads: int, rng):
        self.attention = MultiHead(width, heads, rng)
        self.up, self.down = random_matrix(width, 4 * width, rng), random_matrix(4 * width, width, rng)

    def feed(self, v: list[float]) -> list[float]:
        wide = [max(0.0, x) for x in matmul([v], self.up)[0]]
        return matmul([wide], self.down)[0]

class TinyGPT:
    def __init__(self, vocabulary: int, width: int, heads: int, layers: int, rng):
        self.width = width
        self.table = random_matrix(vocabulary, width, rng)
        self.layers = [Layer(width, heads, rng) for _ in range(layers)]

    def _scores(self, x: list[list[float]]) -> list[float]:
        return matmul([normalise(x[0])], list(zip(*self.table)))[0]

    def logits(self, ids: list[int]) -> list[float]:
        x = add_positions([self.table[i] for i in ids])
        for layer in self.layers:
            x = block(x, layer.attention, layer.feed)
        return self._scores(x)

    def _step(self, i: int, p: int, memories: list[dict]) -> list[float]:
        position = add_positions([[0.0] * self.width])[0]
        x = [a + b for a, b in zip(self.table[i], position)]
        for layer, memory in zip(self.layers, [{} for _ in self.layers]):
            x = [a + b for a, b in zip(x, layer.attention.step(normalise(x), memory))]
            x = [a + b for a, b in zip(x, layer.feed(normalise(x)))]
        return self._scores([x])

    def write(self, ids: list[int], n: int) -> list[int]:
        ids, memories, start = list(ids), [{} for _ in self.layers], len(ids)
        for p in range(start + n - 1):
            scores = self._step(ids[p], p, memories)
            if p >= start - 1:
                ids.append(scores.index(max(scores)))
        return ids

    def write_slowly(self, ids: list[int], n: int) -> list[int]:
        ids = list(ids)
        for _ in range(n):
            scores = self.logits(ids)
            ids.append(scores.index(max(scores)))
        return ids

    def size(self) -> int:
        tables = [self.table]
        for l in self.layers:
            tables += [l.attention.q, l.attention.k, l.attention.v, l.attention.out, l.up, l.down]
        return sum(len(t) * len(t[0]) for t in tables)
=== lines
return matmul([normalise(x[0])], list(zip(*self.table)))[0] :: Predicts from the first word. The last position has seen everything.
position = add_positions([[0.0] * self.width])[0] :: Every new word thinks it is the first word of the text.
for layer, memory in zip(self.layers, [{} for _ in self.layers]): :: A new, empty memory for every word, so it forgets the text.
=== check
One score per word :: len(_m.logits([1, 2, 3])) == 11
Order matters :: _m.logits([1, 2, 3]) != _m.logits([2, 1, 3])
Fast and slow agree, for every start :: all(_m.write(s, 6) == _m.write_slowly(s, 6) for s in ([1], [4, 2, 9], [5, 5, 5, 0, 7]))
Keeps the start :: _m.write([4, 2], 3)[:2] == [4, 2] and len(_m.write([4, 2], 3)) == 5
Counts its numbers :: _m.size() == 11 * 8 + 2 * (4 * 64 + 2 * 8 * 32)
=== helpers
import random as _rnd
_m = TinyGPT(vocabulary=11, width=8, heads=2, layers=2, rng=_rnd.Random(3))
=== hint
One step: vector plus position, then for every layer `x = x + attention.step(normalise(x))` and `x = x + feed(normalise(x))`.
=== solution
from block import add_positions, block, normalise
from layer import MultiHead, matmul, random_matrix

class Layer:
    def __init__(self, width: int, heads: int, rng):
        self.attention = MultiHead(width, heads, rng)
        self.up, self.down = random_matrix(width, 4 * width, rng), random_matrix(4 * width, width, rng)

    def feed(self, v: list[float]) -> list[float]:
        wide = [max(0.0, x) for x in matmul([v], self.up)[0]]
        return matmul([wide], self.down)[0]

class TinyGPT:
    def __init__(self, vocabulary: int, width: int, heads: int, layers: int, rng):
        self.width = width
        self.table = random_matrix(vocabulary, width, rng)
        self.layers = [Layer(width, heads, rng) for _ in range(layers)]

    def _scores(self, x: list[list[float]]) -> list[float]:
        return matmul([normalise(x[-1])], list(zip(*self.table)))[0]

    def logits(self, ids: list[int]) -> list[float]:
        x = add_positions([self.table[i] for i in ids])
        for layer in self.layers:
            x = block(x, layer.attention, layer.feed)
        return self._scores(x)

    def _step(self, i: int, p: int, memories: list[dict]) -> list[float]:
        position = add_positions([[0.0] * self.width] * (p + 1))[p]
        x = [a + b for a, b in zip(self.table[i], position)]
        for layer, memory in zip(self.layers, memories):
            x = [a + b for a, b in zip(x, layer.attention.step(normalise(x), memory))]
            x = [a + b for a, b in zip(x, layer.feed(normalise(x)))]
        return self._scores([x])

    def write(self, ids: list[int], n: int) -> list[int]:
        ids, memories, start = list(ids), [{} for _ in self.layers], len(ids)
        for p in range(start + n - 1):
            scores = self._step(ids[p], p, memories)
            if p >= start - 1:
                ids.append(scores.index(max(scores)))
        return ids

    def write_slowly(self, ids: list[int], n: int) -> list[int]:
        ids = list(ids)
        for _ in range(n):
            scores = self.logits(ids)
            ids.append(scores.index(max(scores)))
        return ids

    def size(self) -> int:
        tables = [self.table]
        for l in self.layers:
            tables += [l.attention.q, l.attention.k, l.attention.v, l.attention.out, l.up, l.down]
        return sum(len(t) * len(t[0]) for t in tables)
```

## What you have now

A GPT. In the large models, the tables contain billions of trained numbers instead of a few hundred random ones, and some details differ. But you could open the code of a real one, such as nanoGPT, and recognise nearly every line.

Since you know every table, you can also count them, for any model in the world.

```play Fast and slow, the same answer
look :: Both write the same words. Compare how the time grows when the text gets longer.
pick n = 5:5 words, 15:15 words, 30:30 words :: Write
===
import random, time, view
from tinygpt import TinyGPT
m = TinyGPT(20, 16, 2, 2, random.Random(3))
t = time.perf_counter(); a = m.write([1, 2, 3], n); fast = time.perf_counter() - t
t = time.perf_counter(); b = m.write_slowly([1, 2, 3], n); slow = time.perf_counter() - t
view.bars([["With memory", fast, f"{fast * 1000:.0f} ms"], ["From the start each time", slow, f"{slow * 1000:.0f} ms"]], "Time to write", max(fast, slow))
view.say("The words are the same." if a == b else "The words differ!", "good" if a == b else "bad")
```
