---
title: LoRA: train a small correction
stage: The parts that do the work
file: lora.py
gives: Fine-tuning that fits on one graphics card
prod: You'd write `LoraConfig(r=16, lora_alpha=32, target_modules=...)`. You get a file of about 100 MB instead of 16 GB, so one server can load the model once and keep a hundred of these, one per customer.
deep: fine-tuning#LoRA | fine-tuning#LoRA's settings | self-hosting#Several adapters, one model
---
To train all the numbers of a model with 8 billion of them, you need more than 100 GB of memory on graphics cards. Few people have that. The solution is called [[lora]], and the idea is surprisingly simple: do not touch the model. Learn only a **correction** to it.

The correction of a large matrix would be just as large. But it does not have to be exact. It is made from two **thin** matrices, `up` and `down`, whose product has the right size:

```python
up = [[1.0], [2.0], [3.0]]
down = [[10.0, 20.0, 30.0]]
product = [[sum(up[i][k] * down[k][j] for k in range(1)) for j in range(3)] for i in range(3)]
for row in product:
    print(row)
print("stored:", 3 * 1 + 1 * 3, "numbers instead of", 3 * 3)
```

```output
[10.0, 20.0, 30.0]
[20.0, 40.0, 60.0]
[30.0, 60.0, 90.0]
stored: 6 numbers instead of 9
```

How thin they are is called the **rank**. Here it is 1. With 3 × 3 it hardly saves anything. With a real matrix it does:

```python
for rank in [1, 8, 64]:
    print(f"rank {rank:2}: {rank * (4096 + 4096):>9,} of {4096 * 4096:,}")
```

```output
rank  1:     8,192 of 16,777,216
rank  8:    65,536 of 16,777,216
rank 64:   524,288 of 16,777,216
```

With rank 8, less than half a percent has to be trained.

## At the beginning, nothing should change

Before training, the correction must be zero, so that the model is exactly what it was. So `up` begins with nothing but zeros. Then the product is zero too.

```predict
Q: Why not simply begin with zeros in `down` as well?
- One could, that makes no difference >> In which direction should `up` move then?
+ Then neither would ever move >> The step for `up` depends on `down`, and the other way round. If both are zero, both steps are zero. So one is zero, and the other has small random numbers.
- Because random numbers are always better >> In `up` they would damage the model before the training starts.
```

`train_adapter` is already there. You may read it, but do not have to: it moves both matrices a little in the direction in which the difference becomes smaller.

```build
=== task
1. `new_adapter`: `up` (rows × rank) must consist only of zeros. `down` keeps its random numbers.
2. `apply_adapter`: return `frozen` plus the product of `up` and `down`. At place `i, j`, the product is the sum over `k` of `up[i][k] * down[k][j]`.
3. `count_parameters`: how many numbers are trained? Both thin matrices together.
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

## What you have now

Fine-tuning that fits on a single card. The correction is a file of about 100 MB, instead of 16 GB for the whole model. A server can therefore load the model once and keep a hundred corrections beside it, one for each customer.

For this training you need the **right** answer for each question. What if there isn't one?
