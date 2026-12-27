---
title: Send the blame backwards
stage: The parts that do the work
file: backward.py
gives: For every weight, which way to nudge it
prod: PyTorch does all of this in one line, `loss.backward()`. If your loss suddenly shows `nan`, the gradients have probably blown up. Try a smaller learning rate or gradient clipping.
deep: neural-networks#Backpropagation, one number at a time | maths-you-use#Slopes: how learning happens
---
The result is wrong. Whose fault is it? Start at the result and walk back through the history, multiplying slopes on the way. That is [[backpropagation]], and the rule for multiplying is the **chain rule** from school.

```build
=== task
Set the result's `grad` to 1. Then visit every number, results before their parents, and add `slope * grad` to each parent. A number used twice collects blame from both uses.
=== starter
def backward(result) -> None:
    order, seen = [], set()

    def visit(v):
        if id(v) in seen:
            return
        seen.add(id(v))
        for parent in v.parents:
            visit(parent)
        order.append(v)

    visit(result)
    result.grad = 1.0
    for v in order:
        for parent, slope in zip(v.parents, v.slopes):
            parent.grad = slope * v.grad
=== lines
order.append(v) :: A number is added after its parents. This is a **topological sort**, the same thing a build tool does to decide what to compile first.
for v in order: :: Parents come first in `order`, but blame must flow the other way: from the result to the inputs. Walk through it in reverse.
parent.grad = slope * v.grad :: With `=`, the second use of a number overwrites the first. It must be `+=`. This is also why every training loop resets gradients to zero before the next round.
=== check
Through a product :: _grads(lambda a, b: a * b, 2, 3) == [3, 2] :: Go through `order` in reverse.
Through two steps :: _grads(lambda a, b: (a + b) * b, 2, 3) == [3, 8] :: `b` is used twice. Add up, do not overwrite.
Matches a measurement :: abs(_grads(lambda a, b: (a * b).tanh(), 0.5, 0.8)[0] - _measured()) < 1e-4
=== helpers
import math
from value import Value
def _grads(f, a, b):
    a, b = Value(a), Value(b)
    backward(f(a, b))
    return [a.grad, b.grad]
def _measured():
    h = 1e-6
    return (math.tanh((0.5 + h) * 0.8) - math.tanh(0.5 * 0.8)) / h
=== hint
`for v in reversed(order):` and `parent.grad += slope * v.grad`.
=== solution
def backward(result) -> None:
    order, seen = [], set()

    def visit(v):
        if id(v) in seen:
            return
        seen.add(id(v))
        for parent in v.parents:
            visit(parent)
        order.append(v)

    visit(result)
    result.grad = 1.0
    for v in reversed(order):
        for parent, slope in zip(v.parents, v.slopes):
            parent.grad += slope * v.grad
```

The last check is worth stealing: nudge the input a tiny bit, measure what happens, compare. It is how people test training code.
