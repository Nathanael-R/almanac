---
title: Make it less wrong, many times
stage: The parts that do the work
file: training.py
gives: The training loop, the same five lines everywhere
prod: `for batch in data: optimizer.zero_grad(); loss = ...; loss.backward(); optimizer.step()`. Learn to see these five lines and you can read almost any training script.
deep: neural-networks#Train one | neural-networks#Mini-batches | neural-networks#The learning rate over time
---
[[loss]] is one number for "how wrong". [[gradient-descent]] moves each weight a small step in the direction that lowers it. The size of the step is the [[learning-rate]], and it is the dial that ruins most first attempts.

```build
=== task
For each step: reset the gradients, compute the average squared error over all rows, go backwards, move every weight by `-rate * grad`. Return the list of losses.
=== starter
from backward import backward

def train(net, rows, steps: int, rate: float) -> list[float]:
    losses = []
    for _ in range(steps):
        loss = sum((net(x) + -y) * (net(x) + -y) for x, y in rows) * (1 / len(rows))
        losses.append(loss.value)
    return losses
=== lines
loss = sum( :: Squaring makes every error positive, and punishes one big miss more than two small ones. For words, the loss is `-log(probability)`, the surprise from the language model project.
losses.append(loss.value) :: After this: `backward(loss)`, then the nudge. The minus sign matters. With a plus, you climb: the model gets steadily worse and you will wonder why.
=== check
Gets better :: _run(40, 0.5)[-1] < _run(40, 0.5)[0] * 0.6
Zero steps, nothing happens :: _run(0, 0.5) == []
Resets the gradients :: _steady() :: Set `w.grad = 0.0` for all weights at the start of every step.
=== helpers
import random
from network import Net
from messages import ROWS
def _run(steps, rate): return train(Net([2, 4, 1], random.Random(4)), ROWS, steps, rate)
def _steady():
    n = Net([2, 4, 1], random.Random(4)); before = [w.value for w in n.weights()]
    for w in n.weights(): w.grad = 1000.0
    train(n, ROWS, 1, 0.1)
    return any(w.value != b for w, b in zip(n.weights(), before)) and all(abs(w.value - b) < 1 for w, b in zip(n.weights(), before))
=== hint
Start of the loop: `for w in net.weights(): w.grad = 0.0`. End: `for w in net.weights(): w.value -= rate * w.grad`.
=== solution
from backward import backward

def train(net, rows, steps: int, rate: float) -> list[float]:
    losses = []
    for _ in range(steps):
        for w in net.weights():
            w.grad = 0.0
        errors = [net(x) + -y for x, y in rows]
        loss = sum(e * e for e in errors) * (1 / len(rows))
        backward(loss)
        for w in net.weights():
            w.value -= rate * w.grad
        losses.append(loss.value)
    return losses
```

```play Find the right step size
select rate = 0.01, 0.5, 9 :: Learning rate
===
from training import train
from network import Net
from messages import ROWS
import view, random
losses = train(Net([2, 4, 1], random.Random(4)), ROWS, 60, float(rate))
view.curve([("Loss", losses or [1])], "Loss", "steps")
view.say({"0.01": "Too small. It learns, but you will wait forever.", "0.5": "A steady fall that flattens out. This is what you want to see.", "9": "Too large. It jumps over the valley instead of walking into it."}[rate])
```
