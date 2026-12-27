---
title: The training loop people really use
stage: The working program
file: fitting.py
gives: Training that shuffles, stops in time and keeps the best version
prod: The Hugging Face `Trainer` and PyTorch Lightning do what this function does, with a lot more options. When someone says "epoch 7, val loss 0.31", they're reading from the same kind of history list.
deep: neural-networks | machine-learning
---
`train` looks at all rows for every step. Real loops take a small **batch**, step, and take the next. One pass over all rows is an **epoch**. After every epoch they measure the [[loss]] on rows kept aside. When that stops falling, more training is only [[overfitting]].

Two details decide whether it works. Rows are shuffled every time, because a batch of only spam teaches "everything is spam". And the weights you keep are those of the **best** epoch, not of the last.

```build
=== task
`batches` yields shuffled groups of `size` rows, every row once, without touching the caller's list. `loss_on` is the average squared error, as a plain number. `fit` runs up to `epochs`, takes one `train` step per batch, stops after `patience` epochs without improvement, puts the best weights back, and returns the validation losses.
=== starter
from training import train

def batches(rows: list, size: int, rng):
    order = rows
    for i in range(0, len(order) - size + 1, size):
        yield order[i:i + size]

def loss_on(net, rows: list) -> float:
    return sum((net(x).value - y) ** 2 for x, y in rows) / len(rows)

def fit(net, train_rows, val_rows, epochs: int, size: int, rate: float, rng, patience: int = 5) -> list[float]:
    history, best, lowest = [], [w.value for w in net.weights()], float("inf")
    for epoch in range(epochs):
        for batch in batches(train_rows, size, rng):
            train(net, batch, 1, rate)
        history.append(loss_on(net, val_rows))
        if history[-1] < lowest:
            lowest, best = history[-1], [w.value for w in net.weights()]
        elif epoch - history.index(lowest) >= patience:
            break
    pass
    return history
=== lines
order = rows :: Always the same order, and here all spam comes first.
range(0, len(order) - size + 1, size) :: Drops the last, smaller batch. Those rows are never learned from.
pass :: Leaves you with the last epoch, which is worse than the best one. That is why you stopped.
=== check
Every row once per epoch :: sorted(r for b in batches(ROWS, 5, _r()) for r in b) == sorted(ROWS)
The list you gave stays as it was :: _same()
Shuffled :: [r for b in batches(ROWS, 5, _r()) for r in b] != ROWS
It learns :: _fit()[0][-1] < _fit()[0][0]
Best weights are put back :: _best() is True
Stops early :: len(_noise()) < 40
=== helpers
import random
from messages import ROWS
from network import Net
def _r(): return random.Random(3)
def _same(): rows = ROWS[:]; list(batches(rows, 4, _r())); return rows == ROWS
def _fit(): net = Net([2, 3, 1], random.Random(1)); return fit(net, ROWS[::2], ROWS[1::2], 15, 3, 0.1, _r()), net
def _bad(): rows = [(x, -y) for x, y in ROWS[1::2]]; net = Net([2, 3, 1], random.Random(1)); return fit(net, ROWS[::2], rows, 40, 3, 0.1, _r(), 3), net, rows
def _noise(): return _bad()[0]
def _best(): h, net, rows = _bad(); return abs(loss_on(net, rows) - min(h)) < 1e-9
=== hint
Keep `best = [w.value for w in net.weights()]` whenever the loss is lower than ever before.
=== solution
from training import train

def batches(rows: list, size: int, rng):
    order = rows[:]
    rng.shuffle(order)
    for i in range(0, len(order), size):
        yield order[i:i + size]

def loss_on(net, rows: list) -> float:
    return sum((net(x).value - y) ** 2 for x, y in rows) / len(rows)

def fit(net, train_rows, val_rows, epochs: int, size: int, rate: float, rng, patience: int = 5) -> list[float]:
    history, best, lowest = [], [w.value for w in net.weights()], float("inf")
    for epoch in range(epochs):
        for batch in batches(train_rows, size, rng):
            train(net, batch, 1, rate)
        history.append(loss_on(net, val_rows))
        if history[-1] < lowest:
            lowest, best = history[-1], [w.value for w in net.weights()]
        elif epoch - history.index(lowest) >= patience:
            break
    for w, v in zip(net.weights(), best):
        w.value = v
    return history
```

```play Watch training go right, and wrong
look :: Find the lowest point of the curve. With too large a rate there hardly is one.
pick rate = 0.02:Tiny steps, 0.1:Good steps, 1.5:Huge steps :: Learning rate
pick size = 1:One row, 3:Three rows, 8:All rows :: Batch
===
import random, view
from messages import ROWS
from network import Net
from fitting import fit
rows = ROWS[:]; random.Random(2).shuffle(rows)
h = fit(Net([2, 3, 1], random.Random(1)), rows[:8], rows[8:], 25, size, rate, random.Random(3), 25)
view.curve([["Loss on unseen rows", h]], "Epoch by epoch", "epoch")
view.figures([["Best", f"{min(h):.2f}", ""], ["At epoch", h.index(min(h)) + 1, ""]])
```
