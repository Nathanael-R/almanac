---
title: Train a small correction
stage: The parts that do the work
file: lora.py
gives: Fine-tuning that fits on one graphics card
prod: You'd write `LoraConfig(r=16, lora_alpha=32, target_modules=...)`. You get a file of about 100 MB instead of 16 GB, so one server can load the model once and keep a hundred of these, one per customer.
deep: fine-tuning#LoRA | fine-tuning#LoRA's settings | self-hosting#Several adapters, one model
---
A model of 8 billion numbers needs over 100 GB of memory to train fully. [[lora]] leaves all of them **frozen** and learns a small correction next to each large matrix: two thin matrices, `up` and `down`, whose product is added. A thin matrix has few numbers.

```build
=== task
`new_adapter(rows, cols, rank)` returns `{"up", "down"}`: `up` is rows × rank, all **zero**; `down` is rank × cols, small random numbers. `apply_adapter` returns `frozen + up·down`. `count_parameters` counts the trained numbers. `train_adapter` is given.
=== starter
import random

def new_adapter(rows: int, cols: int, rank: int) -> dict:
    r = random.Random(0)
    make = lambda a, b: [[r.gauss(0, 0.3) for _ in range(b)] for _ in range(a)]
    return {"up": make(rows, rank), "down": make(rank, cols)}

def apply_adapter(frozen: list[list[float]], a: dict) -> list[list[float]]:
    return frozen

def count_parameters(rows: int, cols: int, rank: int) -> int:
    return rows * cols

def train_adapter(a: dict, frozen, wanted, steps: int, rate: float = 0.05) -> dict:
    up, down = [r[:] for r in a["up"]], [r[:] for r in a["down"]]
    for _ in range(steps):
        now = apply_adapter(frozen, {"up": up, "down": down})
        err = [[n - w for n, w in zip(x, y)] for x, y in zip(now, wanted)]
        gu = [[sum(e * down[k][j] for j, e in enumerate(row)) for k in range(len(down))] for row in err]
        gd = [[sum(err[i][j] * up[i][k] for i in range(len(up))) for j in range(len(down[0]))] for k in range(len(down))]
        up = [[u - rate * g for u, g in zip(x, y)] for x, y in zip(up, gu)]
        down = [[d - rate * g for d, g in zip(x, y)] for x, y in zip(down, gd)]
    return {"up": up, "down": down}
=== lines
"up": make(rows, rank) :: With random numbers here, the model is damaged before training begins. With zeros, the correction starts as nothing, and the model as itself. `down` must **not** be zero as well: then neither would ever move.
return frozen :: Add the product: at place `i, j` it is the sum over `k` of `up[i][k] * down[k][j]`. After training you can add it for good ("merge") or keep it apart and swap it.
return rows * cols :: Two thin matrices: `rank * (rows + cols)`. For 4096 × 4096 and rank 8, that is 65,536 instead of 16.8 million.
=== check
Starts as nothing :: apply_adapter(FROZEN, new_adapter(8, 8, 2)) == FROZEN
Adds the product :: apply_adapter([[1.0, 1.0]], {"up": [[2.0]], "down": [[3.0, 4.0]]}) == [[7.0, 9.0]]
Counts what is trained :: count_parameters(4096, 4096, 8) == 65536
Can learn the change :: _left(2) < 0.2
=== helpers
from target import FROZEN, WANTED
def _dist(a, b): return sum((x - y) ** 2 for r, s in zip(a, b) for x, y in zip(r, s)) ** .5
def _left(rank): return _dist(apply_adapter(FROZEN, train_adapter(new_adapter(8, 8, rank), FROZEN, WANTED, 300)), WANTED) / _dist(FROZEN, WANTED)
=== hint
`[[f + sum(up[i][k] * down[k][j] for k in range(len(down))) for j, f in enumerate(row)] for i, row in enumerate(frozen)]`
=== solution
import random

def new_adapter(rows: int, cols: int, rank: int) -> dict:
    r = random.Random(0)
    return {"up": [[0.0] * rank for _ in range(rows)], "down": [[r.gauss(0, 0.3) for _ in range(cols)] for _ in range(rank)]}

def apply_adapter(frozen: list[list[float]], a: dict) -> list[list[float]]:
    up, down = a["up"], a["down"]
    return [[f + sum(up[i][k] * down[k][j] for k in range(len(down))) for j, f in enumerate(row)] for i, row in enumerate(frozen)]

def count_parameters(rows: int, cols: int, rank: int) -> int:
    return rank * (rows + cols)

def train_adapter(a: dict, frozen, wanted, steps: int, rate: float = 0.05) -> dict:
    up, down = [r[:] for r in a["up"]], [r[:] for r in a["down"]]
    for _ in range(steps):
        now = apply_adapter(frozen, {"up": up, "down": down})
        err = [[n - w for n, w in zip(x, y)] for x, y in zip(now, wanted)]
        gu = [[sum(e * down[k][j] for j, e in enumerate(row)) for k in range(len(down))] for row in err]
        gd = [[sum(err[i][j] * up[i][k] for i in range(len(up))) for j in range(len(down[0]))] for k in range(len(down))]
        up = [[u - rate * g for u, g in zip(x, y)] for x, y in zip(up, gu)]
        down = [[d - rate * g for d, g in zip(x, y)] for x, y in zip(down, gd)]
    return {"up": up, "down": down}
```
