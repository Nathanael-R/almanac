---
title: A number that remembers
stage: The parts that do the work
file: value.py
gives: Arithmetic that records how each result was made
prod: In PyTorch this is a tensor with `requires_grad=True`. The history it keeps is the **computation graph**. Storing that history is why training a model takes several times more memory than using one.
deep: neural-networks#One neuron | neural-networks#Why training needs far more memory than using
---
**What is a [[neural-network]]?** A formula with many adjustable numbers, called [[parameters|weights]]. Training means nudging the weights until the formula's answers are right.

To know which way to nudge, you need to know how each weight influenced the result. So our numbers will remember which numbers they were made from.

```build
=== task
Finish `+` and `*`. Each returns a new `Value` that knows its two parents, and the **slope** towards each: how much the result changes when that parent grows a little.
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
