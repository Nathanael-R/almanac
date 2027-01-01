---
title: Train the network with gradient descent
stage: The parts that do the work
file: training.py
gives: The training loop, the same few lines everywhere
prod: In PyTorch the loop is `optimizer.zero_grad()`, work out the `loss`, `loss.backward()`, `optimizer.step()`. Once you can spot those lines, most training scripts are easy to follow.
deep: neural-networks#Train one | neural-networks#Mini-batches | neural-networks#The learning rate over time
---
Everything is ready: a network that answers, and a way to trace an answer back to each weight. Learning combines the two.

## One number for "how wrong?"

First you need to measure the mistake. For each example, take the difference between the answer and the right answer, and square it. The average over all examples is the [[loss]]:

```python
answers = [0.8, -0.2, 0.1]
right = [1, -1, 1]
errors = [a - r for a, r in zip(answers, right)]
print([round(e, 2) for e in errors])
print(round(sum(e * e for e in errors) / len(errors), 3))
```

```output
[-0.2, 0.8, -0.9]
0.497
```

Squaring makes all errors positive, and it punishes one big mistake more than several small ones. A loss of 0 means that everything is right.

## Go downhill

The gradient of a weight says how the loss changes when the weight grows. If the gradient is positive, growing makes things worse, so you make the weight **smaller**. In short: move against the gradient. This is [[gradient-descent]].

How far you move is set by the [[learning-rate]]. Here is the idea with a single weight whose best value is 3:

```python
def descend(rate):
    w = 0.0
    path = []
    for _ in range(5):
        grad = 2 * (w - 3)
        w -= rate * grad
        path.append(round(w, 2))
    return path

print("0.05:", descend(0.05))
print("0.4: ", descend(0.4))
print("1.1: ", descend(1.1))
```

```output
0.05: [0.3, 0.57, 0.81, 1.03, 1.23]
0.4:  [2.4, 2.88, 2.98, 3.0, 3.0]
1.1:  [6.6, -1.32, 8.18, -3.22, 10.46]
```

The first is on the way but slow. The second gets there quickly. The third jumps over the goal, further each time, and gets worse and worse.

## The loop

1. Set all gradients to 0. `backward` **adds** to them, so the old ones would otherwise be counted again.
2. Compute the loss.
3. Call `backward(loss)`.
4. Move every weight by `-rate * grad`.

```predict
Q: Someone writes `w.value += rate * w.grad`, with a plus. What do they see?
- Nothing changes >> The weights do move, only in the wrong direction.
+ The loss grows with every step >> They walk uphill. If your loss grows steadily, check this sign first.
- It learns more slowly >> It does not learn at all.
```

```build
=== task
`train(net, rows, steps, rate)` repeats the training step and returns the loss of every step. Each row is a pair `(inputs, right_answer)`.

The loss is already computed. Add the other three parts of the loop:

1. Before the loss: set `grad` to `0.0` for every weight.
2. After it: go backwards from the loss.
3. Then move every weight a little, against its gradient.

(`net(x) + -y` is a subtraction. The `Value` class has no `-`, so you add the negative number.)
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

## What you have now

A program that learns from examples. You never told it what spam looks like. In PyTorch the same steps are called `optimizer.zero_grad()`, `loss.backward()` and `optimizer.step()`. Once you recognise them, most training scripts are easy to follow.

The loss falls and falls. That looks like pure success, but it hides a trap, which is the topic of the next lesson.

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
