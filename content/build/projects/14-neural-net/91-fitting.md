---
title: The complete training loop: batches, epochs, best weights
stage: The working program
file: fitting.py
gives: Training that shuffles, stops in time and keeps the best version
prod: The Hugging Face `Trainer` and PyTorch Lightning do what this function does, with a lot more options. When someone says "epoch 7, val loss 0.31", they're reading from the same kind of history list.
deep: neural-networks | machine-learning
---
So far, every step looked at all examples. With a million rows, a single step would take for ever. This lesson turns your simple loop into the one that people use for real work. It needs three additions.

## 1. Batches

Take a small group of rows, a **batch**, do one training step, and go on with the next group. When every row has been used once, one **epoch** is over. `range` can move in steps, which cuts a list into groups:

```python
rows = [1, 2, 3, 4, 5, 6, 7]
for i in range(0, len(rows), 3):
    print(rows[i:i + 3])
```

```output
[1, 2, 3]
[4, 5, 6]
[7]
```

The last group may be smaller. It should be used all the same.

## 2. Shuffling

If the file lists all spam messages first, the first batches contain only spam, and the network learns "everything is spam". So the rows are shuffled at the start of every epoch. `shuffle` changes the list it is given, though, and that list belongs to the caller. Shuffle a copy:

```python
import random

mine = [1, 2, 3, 4, 5]
copy = mine[:]
random.Random(1).shuffle(copy)
print(mine, copy)
same = mine
same.append(6)
print(mine)
```

```output
[1, 2, 3, 4, 5] [3, 4, 5, 1, 2]
[1, 2, 3, 4, 5, 6]
```

`same = mine` makes **no** copy. Both names stand for the same list, as the last line shows. `mine[:]` makes a new one.

## 3. Going back to the best weights

You learned to stop when the validation loss no longer improves. By then, the network has already become a little worse. So keep a copy of all weights whenever the loss reaches a new low, and put them back at the end.

`fit` does it in this order: train on all batches, measure on the validation rows, compare with the lowest loss, stop if there was no improvement for `patience` epochs.

```predict
Q: Training stops after epoch 20. The best validation loss was in epoch 15. What does the network contain if you do not copy anything back?
- The weights of epoch 15 >> Nothing restores them by itself.
+ The weights of epoch 20 >> Which is worse than what you had five epochs ago. Stopping alone is only half of it.
- Random weights >> Training always continues from the current weights.
```

```build
=== task
Three things are missing:

1. `batches` should shuffle a **copy** of the rows with `rng.shuffle`.
2. `batches` must not lose the last, smaller batch. Look at where the `range` ends.
3. At the end of `fit`, put the values in `best` back into the weights of the network. `zip` walks through both lists together.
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

## What you have now

A training loop like the one in PyTorch Lightning or the Hugging Face `Trainer`. When someone says "epoch 7, val loss 0.31", you know exactly which list that number comes from.

Training can take hours. It would be a pity to lose the result.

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
