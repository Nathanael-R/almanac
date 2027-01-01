---
title: Backpropagation: trace the result back to each number
stage: The parts that do the work
file: backward.py
gives: For every weight, which way to change it
prod: PyTorch does all of this in one line, `loss.backward()`. If your loss suddenly shows `nan`, the gradients have probably blown up. Try a smaller learning rate or gradient clipping.
deep: neural-networks#Backpropagation, one number at a time | maths-you-use#Slopes: how learning happens
---
Every `Value` knows the slopes to its direct parents. But a weight at the beginning of a long calculation is not a parent of the result. It is a parent of a parent of a parent. How much does **it** influence the result?

## Multiply along the way

Suppose `a` influences `b` with slope 3, and `b` influences the result with slope 2. If `a` grows by 1, then `b` grows by 3, and the result by 6. You multiply the slopes along the path. This is the **chain rule**.

The influence of a number on the final result is called its **gradient**, `grad` for short. To find all gradients, start at the result, whose gradient is 1, and go backwards. This method is [[backpropagation]].

Here it is by hand for `result = (a + b) * b`, with `a = 2` and `b = 3`:

| Number | Value | Gradient | Why |
|---|---|---|---|
| result | 15 | 1 | the starting point |
| sum `a + b` | 5 | 3 | slope towards the sum is the other factor, `b` |
| `a` | 2 | 3 | 1 × 3, through the sum |
| `b` | 3 | 8 | 1 × 3 through the sum, **plus** 5 directly |

`b` is used twice, so it influences the result in two ways, and both have to be **added**.

You can check such a result by measuring:

```python
def result(a, b):
    return (a + b) * b

tiny = 0.000001
print(round((result(2 + tiny, 3) - result(2, 3)) / tiny, 2))
print(round((result(2, 3 + tiny) - result(2, 3)) / tiny, 2))
```

```output
3.0
8.0
```

## The right order

You may only go on from a number when its own gradient is complete. So every result has to come before its parents. The function `visit` in the exercise makes a list in the opposite order: it adds a number only after all of its parents. `reversed` turns that around:

```python
order = ["a", "b", "sum", "result"]
for name in reversed(order):
    print(name, end=" ")
```

```output
result sum b a
```

`visit` calls **itself** for each parent. A function that does this is called **recursive**. It suits data with branches, because each branch looks like a smaller version of the whole.

```predict
Q: The code says `parent.grad = slope * v.grad` instead of `+=`. For which numbers is the gradient wrong?
- For all of them >> A number that is used only once gets the right value.
+ For numbers that are used more than once >> The second use overwrites the first. In a network nearly every number is used several times.
- For none >> Look at `b` in the table. It needs both contributions.
```

```build
=== task
`backward(result)` fills in `grad` for every number in the calculation. The list `order` is right. Two lines in the last loop are wrong:

1. Go through the numbers from the result back to the inputs.
2. **Add** each contribution to the parent's gradient.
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

## What you have now

For any calculation, you can tell how each number influenced the result. This is the heart of all training. In PyTorch it is one line, `loss.backward()`.

The last check compares your gradient with a measurement: change the input a tiny bit and see what happens. Remember this trick, because people test real training code in the same way.

Next you build something with enough numbers for this to be worthwhile.
