---
title: The whole model, from word to next word
stage: The working program
file: tinygpt.py
gives: A complete GPT that you can read from top to bottom
prod: Andrej Karpathy's nanoGPT has this shape, and so do the open models of today. They differ in details: other positions, other normalising, more layers. Read any model file and you will recognise these lines.
deep: transformers | inference
---
Now everything goes into one class. Words become vectors from a table. Positions are added. Then the same [[attention]] block runs several times. At the end, the vector of the last word is compared with the vector of **every** word in the vocabulary. The closest ones get the highest scores: the [[logits]].

This model is untrained, so it writes nonsense. The machine is complete, and only the numbers in it are random. Training changes the numbers, never this code.

```build
=== task
`logits(ids)` runs the whole text and returns one score per word of the vocabulary for the **last** position. `write(ids, n)` adds `n` words, always the highest score, using `step` with one memory per layer. `write_slowly` does the same with `logits`. `size()` counts all numbers in the model.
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
