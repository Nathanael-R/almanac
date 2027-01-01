---
title: Numbers that remember how they were made
stage: The parts that do the work
file: value.py
gives: Arithmetic that records how each result was made
prod: In PyTorch this is a tensor with `requires_grad=True`. The history it keeps is the **computation graph**. Storing that history is why training a model takes several times more memory than using one.
deep: neural-networks#One neuron | neural-networks#Why training needs far more memory than using
---
**What is a [[neural-network]]?** A formula with many adjustable numbers, called weights or [[parameters]]. You put in some numbers, such as "how many links does this message have?", and you get a number out, such as "how much does it look like spam?". At first the weights are random and the answers are wrong. Training changes the weights step by step until the answers are right.

To change a weight in the right direction, you must know how it influences the result. So this lesson builds numbers that remember where they came from.

## Slope: what happens if I change this a little?

Take `result = a * b` with `a = 2` and `b = 3`. What happens to the result if you raise one of them by a tiny amount?

```python
def result(a, b):
    return a * b

print(result(2, 3))
print(round((result(2.001, 3) - result(2, 3)) / 0.001, 3))
print(round((result(2, 3.001) - result(2, 3)) / 0.001, 3))
```

```output
6
3.0
2.0
```

If `a` grows a little, the result grows **3 times** as much, and 3 is the value of `b`. If `b` grows, the result grows twice as much, and 2 is the value of `a`. This factor is called the **slope**.

- In a **product**, the slope towards one number is the value of the other.
- In a **sum**, both slopes are 1. If one part grows by 1, the sum grows by 1.

## A class that keeps this information

A `Value` holds a number, and in addition the numbers it was made from, its **parents**, and the slope towards each. `grad` is still empty. The next lesson fills it.

You want to write `a + b` with such objects. Python looks for a method called `__add__` when it sees a `+`, and `__mul__` when it sees a `*`:

```python
class Money:
    def __init__(self, amount):
        self.amount = amount

    def __add__(self, other):
        return Money(self.amount + other.amount)

print((Money(3) + Money(4)).amount)
```

```output
7
```

The class also has `tanh`, which squeezes any number into the range from -1 to 1. It is already finished. It bends the line, and without such a bend many layers together could do no more than a single one. Functions with this job are called **activation functions**.

```predict
Q: `c = a * b` with `a = 4` and `b = 10`. You raise `a` by 0.1. By how much does `c` change?
- 0.1 >> That would be the slope of a sum.
+ 1.0 >> The slope towards `a` is the value of `b`, so the change is 10 times 0.1.
- 0.4 >> 4 is the slope towards `b`, not towards `a`.
```

```build
=== task
Finish `__add__` and `__mul__`. The results are already right, but they forget where they came from. Pass three things to `Value(...)`:

1. the result,
2. the two parents as `(self, other)`,
3. the two slopes, in the same order as the parents.
=== starter
import math

class Value:
    def __init__(self, value, parents=(), slopes=()):
        self.value, self.parents, self.slopes, self.grad = value, parents, slopes, 0.0

    def __add__(self, other):
        other = other if isinstance(other, Value) else Value(other)
        return Value(self.value + other.value)

    def __mul__(self, other):
        other = other if isinstance(other, Value) else Value(other)
        return Value(self.value * other.value)

    def tanh(self):
        t = math.tanh(self.value)
        return Value(t, (self,), (1 - t * t,))

    __radd__, __rmul__ = __add__, __mul__
=== lines
self.grad = :: The **gradient**: how much the final result changes when this number changes. It starts at 0 and gets filled in by the next step.
return Value(self.value + other.value) :: If `a` grows by 1, `a + b` grows by 1. So both slopes are 1. Hand over `(self, other)` and `(1, 1)`.
return Value(self.value * other.value) :: If `a` grows by 1, `a * b` grows by `b`. So the slope towards `a` is `b`'s value, and the other way round.
def tanh :: Squeezes any number into -1 to 1. Without a bend like this, a stack of layers would collapse into one straight line, however deep. This is an **activation function**.
=== check
Adds :: (Value(2) + Value(3)).value == 5 and (Value(2) + 3).value == 5
Remembers its parents :: len((Value(2) + Value(3)).parents) == 2
Slopes of a sum :: tuple((Value(2) + Value(3)).slopes) == (1, 1)
Slopes of a product :: tuple((Value(2) * Value(3)).slopes) == (3, 2) :: They swap: `(other.value, self.value)`.
=== hint
`return Value(self.value * other.value, (self, other), (other.value, self.value))`
=== solution
import math

class Value:
    def __init__(self, value, parents=(), slopes=()):
        self.value, self.parents, self.slopes, self.grad = value, parents, slopes, 0.0

    def __add__(self, other):
        other = other if isinstance(other, Value) else Value(other)
        return Value(self.value + other.value, (self, other), (1, 1))

    def __mul__(self, other):
        other = other if isinstance(other, Value) else Value(other)
        return Value(self.value * other.value, (self, other), (other.value, self.value))

    def tanh(self):
        t = math.tanh(self.value)
        return Value(t, (self,), (1 - t * t,))

    __radd__, __rmul__ = __add__, __mul__
```

## What you have now

After a calculation such as `(a + b) * c`, the result knows its parents, they know theirs, and so on back to the beginning. PyTorch does the same and calls it the **computation graph**. Keeping all of it is one reason why training a model needs much more memory than using one.

Now you can walk along this trail, from the result back to every number that took part.
