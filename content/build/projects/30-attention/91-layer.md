---
title: A complete attention layer, with its memory
stage: The working program
file: layer.py
gives: The layer every model repeats, in a slow and a fast version that agree
prod: Serving engines such as vLLM run only the fast version. A test that both versions give the same numbers is the first thing people write when they build one.
deep: transformers | inference
---
So far every head looked at the raw vectors. A real layer first multiplies them by three learned tables: one makes the **queries** (what am I looking for?), one the **keys** (what do I offer?), one the **values** (what do I pass on?). A fourth table mixes the heads' results.

The layer has two ways to run. `__call__` takes the whole text. `step` takes only the newest word and remembers the rest: the [[kv-cache]].

```build
=== task
`matmul(rows, matrix)` multiplies. `MultiHead(vectors)` makes q, k and v, splits them into heads, lets word `i` look at words `0..i`, joins the heads and applies `out`. `step(vector, memory)` does the same for one new word. `memory` is a dict that starts empty and keeps the keys and values per head.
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
