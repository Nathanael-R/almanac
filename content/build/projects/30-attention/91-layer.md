---
title: Multi-head attention with learned tables
stage: The working program
file: layer.py
gives: The layer every model repeats, in a slow and a fast version that agree
prod: Servers like vLLM only run the fast version. The people who write them still test it against the slow one, to check that both give the same numbers.
deep: transformers | inference
---
Up to now each word used its raw vector as query and as key. Then a word can only look for things that are like itself. In "it was tired", *it* should look for a noun, not for another *it*. So a real layer has learned tables that turn one vector into three different ones.

## A table turns a vector into another vector

Multiplying a vector by a table, a **matrix**, gives a new vector. Every number of the result is a dot product with one **column** of the table:

```python
vector = [1, 2]
table = [[1, 0, 2],
         [0, 1, 1]]
print(list(zip(*table)))
print([sum(x * w for x, w in zip(vector, column)) for column in zip(*table)])
```

```output
[(1, 0), (0, 1), (2, 1)]
[1, 2, 4]
```

`zip(*table)` turns rows into columns. Two numbers went in, and three came out.

## The whole layer

| Step | Function |
|---|---|
| 1. Make q, k and v with three tables | `matmul` |
| 2. Cut each into heads | `split_heads` |
| 3. In every head, let word `i` look at words `0` to `i` | `attend` |
| 4. Put the heads together | `join_heads` |
| 5. Mix the results of the heads with a fourth table | `matmul` with `self.out` |

Step 5 is easy to forget. Without it, the results of the heads stay side by side and never meet.

## The mask for free

In step 3 you do not need minus infinity. You simply hand over only the words that are allowed:

```python
words = ["the", "animal", "was", "tired"]
for i in range(3):
    print(words[i], "sees", words[:i + 1])
```

```output
the sees ['the']
animal sees ['the', 'animal']
was sees ['the', 'animal', 'was']
```

## Two ways that must agree

`__call__` runs a whole text. `step` runs only the newest word and keeps the rest in `memory`, which is the KV cache. Both must give the same numbers. That is an excellent test: the slow version is easy to understand, and it checks the fast one.

```predict
Q: You change the last word of a text. Which results of the layer may change?
- All of them >> The earlier words cannot see the last one.
+ Only the result for the last word >> Because of the mask, nothing earlier depends on it. That is exactly what makes the KV cache possible.
- None >> The last word looks at itself, so its own result changes.
```

```build
=== task
Two lines in `__call__` are wrong. `matmul` and `step` are finished, and `step` is a useful model.

1. Word `i` may only look at keys and values from `0` to `i`.
2. The joined result must be multiplied by `self.out`.
=== starter
from attend import attend
from heads import join_heads, split_heads

def matmul(rows: list[list[float]], matrix: list[list[float]]) -> list[list[float]]:
    columns = list(zip(*matrix))
    return [[sum(x * w for x, w in zip(row, col)) for col in columns] for row in rows]

def random_matrix(rows: int, cols: int, rng) -> list[list[float]]:
    return [[rng.gauss(0, cols ** -0.5) for _ in range(cols)] for _ in range(rows)]

class MultiHead:
    def __init__(self, width: int, heads: int, rng):
        self.heads = heads
        self.q, self.k, self.v, self.out = (random_matrix(width, width, rng) for _ in range(4))

    def __call__(self, vectors: list[list[float]]) -> list[list[float]]:
        q3, k3, v3 = (split_heads(matmul(vectors, m), self.heads) for m in (self.q, self.k, self.v))
        done = [[attend(q[i], k, v) for i in range(len(q))] for q, k, v in zip(q3, k3, v3)]
        return join_heads(done)

    def step(self, vector: list[float], memory: dict) -> list[float]:
        q3, k3, v3 = (split_heads(matmul([vector], m), self.heads) for m in (self.q, self.k, self.v))
        done = []
        for h in range(self.heads):
            keys, values = memory.setdefault(h, ([], []))
            keys.append(k3[h][0])
            values.append(v3[h][0])
            done.append([attend(q3[h][0], keys, values)])
        return matmul(join_heads(done), self.out)[0]
=== lines
attend(q[i], k, v) :: Looks at words that come later. In training the model could simply copy the answer.
return join_heads(done) :: The heads' results stay side by side and never mix.
=== check
Multiplies :: matmul([[1, 2]], [[1, 0, 2], [0, 1, 1]]) == [[1, 2, 4]]
One row per word :: [len(r) for r in _l()(_v)] == [8, 8, 8]
A later word changes nothing earlier :: _near(_l()(_v)[:2], _l()(_v[:2]))
Heads really differ :: not _near(_l(1)(_v), _l(2)(_v))
Step by step gives the same numbers :: _near(_steps(), _l()(_v))
The mixing table is used :: _mix() is True
=== helpers
import random as _rnd
_g = _rnd.Random(7); _v = [[_g.gauss(0, 1) for _ in range(8)] for _ in range(3)]
def _l(h=2): return MultiHead(8, h, _rnd.Random(1))
def _near(a, b): return len(a) == len(b) and all(abs(x - y) < 1e-9 for r, s in zip(a, b) for x, y in zip(r, s))
def _steps(): l, m = _l(), {}; return [l.step(v, m) for v in _v]
def _mix(): l = _l(); a = l(_v); l.out = [[2 * x for x in r] for r in l.out]; return _near(l(_v), [[2 * x for x in r] for r in a])
=== hint
In `step`, `split_heads([row], heads)` gives one short vector per head: `[h][0]`. Append it to that head's list, then `attend`.
=== solution
from attend import attend
from heads import join_heads, split_heads

def matmul(rows: list[list[float]], matrix: list[list[float]]) -> list[list[float]]:
    columns = list(zip(*matrix))
    return [[sum(x * w for x, w in zip(row, col)) for col in columns] for row in rows]

def random_matrix(rows: int, cols: int, rng) -> list[list[float]]:
    return [[rng.gauss(0, cols ** -0.5) for _ in range(cols)] for _ in range(rows)]

class MultiHead:
    def __init__(self, width: int, heads: int, rng):
        self.heads = heads
        self.q, self.k, self.v, self.out = (random_matrix(width, width, rng) for _ in range(4))

    def __call__(self, vectors: list[list[float]]) -> list[list[float]]:
        q3, k3, v3 = (split_heads(matmul(vectors, m), self.heads) for m in (self.q, self.k, self.v))
        done = [[attend(q[i], k[:i + 1], v[:i + 1]) for i in range(len(q))] for q, k, v in zip(q3, k3, v3)]
        return matmul(join_heads(done), self.out)

    def step(self, vector: list[float], memory: dict) -> list[float]:
        q3, k3, v3 = (split_heads(matmul([vector], m), self.heads) for m in (self.q, self.k, self.v))
        done = []
        for h in range(self.heads):
            keys, values = memory.setdefault(h, ([], []))
            keys.append(k3[h][0])
            values.append(v3[h][0])
            done.append([attend(q3[h][0], keys, values)])
        return matmul(join_heads(done), self.out)[0]
```

## What you have now

The real thing: multi-head attention with learned tables, in a slow and a fast version that agree. (They are not learned yet. They contain random numbers.)

One step remains until this is a language model.
