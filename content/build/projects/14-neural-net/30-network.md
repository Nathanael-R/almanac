---
title: Build a network out of neurons
stage: The parts that do the work
file: network.py
gives: A small network you can call like a function
prod: Frameworks write layer sizes the same way: inputs, hidden neurons, outputs, as in `[2, 4, 1]`. A "7B model" is one where the weights and biases add up to 7 billion numbers.
deep: neural-networks#Words you will hear | neural-networks#Keeping deep networks trainable
---
You have numbers that can be traced. Now arrange them into a network.

## One neuron

A **neuron** takes in some numbers and gives back one. It multiplies each by a weight of its own, and adds it all up. Then it adds one more adjustable number, called the **bias**. At the end, `tanh` squeezes the result into the range from -1 to 1:

```python
import math

inputs = [0.9, 0.8]
weights = [1.0, 2.0]
bias = -0.5
total = sum(w * x for w, x in zip(weights, inputs)) + bias
print(round(total, 2), "->", round(math.tanh(total), 2))
```

```output
2.0 -> 0.96
```

The weights say how important each input is. The bias moves the point at which the neuron switches from "rather no" (below 0) to "rather yes" (above 0).

## Layers

Several neurons that look at the same inputs form a **layer**. The outputs of one layer are the inputs of the next. The sizes are written as a list: `[2, 4, 1]` means two inputs, a layer of four neurons, and one neuron at the end that gives the answer.

How many adjustable numbers is that? Each neuron has one weight per input, plus its bias:

```python
sizes = [2, 4, 1]
for n_in, n_out in zip(sizes, sizes[1:]):
    print(f"{n_out} neurons with {n_in} inputs each: {n_out * (n_in + 1)} numbers")
```

```output
4 neurons with 2 inputs each: 12 numbers
1 neurons with 4 inputs each: 5 numbers
```

Together 17. A "7B model" has 7 billion of them.

In the code, a neuron is a list of `Value`s, with the bias as the **last** one. A layer is a list of neurons, and the network is a list of layers.

`sum` can take a second argument, the value to start from. `sum(..., neuron[-1])` starts with the bias. And since `zip` stops at the shorter list, the bias is left out of the multiplication by itself.

If a class has a method `__call__`, you can use its objects like functions: `net([0.9, 0.8])`.

```predict
Q: All weights start at 0. After training, the four neurons of the first layer are still identical. Why?
- 0 is too small to learn from >> A weight of 0 can change. The problem is that all of them are the same.
+ They all compute the same, so they all get the same correction >> Nothing ever makes them different. Four neurons then do the work of one. Random starting values solve it.
- The network has too few layers >> The same happens in every layer with equal starting values.
```

```build
=== task
1. In `__init__`, give each weight a random start with `rng.uniform(-1, 1)` instead of `0.0`.
2. In `__call__`, compute the outputs of each layer from `values`, and make them the new `values` for the next layer.
3. `weights()` returns all adjustable numbers in a single flat list.

For the third, a comprehension can contain several `for` parts. They are read from left to right, like nested loops.
=== starter
from value import Value

class Net:
    def __init__(self, sizes: list[int], rng):
        self.layers = [[[Value(0.0) for _ in range(n_in + 1)] for _ in range(n_out)]
                       for n_in, n_out in zip(sizes, sizes[1:])]

    def __call__(self, inputs):
        values = list(inputs)
        for layer in self.layers:
            pass
        return values[0]

    def weights(self):
        return []
=== lines
Value(0.0) :: If all weights start equal, all neurons in a layer compute the same and learn the same: four neurons doing the work of one. Random starts break the tie. Use `rng.uniform(-1, 1)`.
n_in + 1 :: One weight per input, plus one bias. The bias moves the decision line away from zero.
for layer in self.layers :: Compute **all** neurons of the layer from the old `values`, and only then replace `values`.
=== check
Counts its weights :: len(Net([2, 4, 1], _rng()).weights()) == 17 :: 4 neurons × 3, plus 1 neuron × 5.
Starts uneven :: len({w.value for w in Net([2, 3, 1], _rng()).weights()}) > 5
Gives one number between -1 and 1 :: -1 < Net([2, 4, 1], _rng())([0.5, 0.2]).value < 1 and Net([2, 4, 1], _rng())([0.5, 0.2]).value != 0.5
One neuron, by hand :: abs(_by_hand() - 0.7616) < 1e-3
=== helpers
import random
def _rng(): return random.Random(1)
def _by_hand():
    n = Net([2, 1], _rng())
    for w, v in zip(n.weights(), [1.0, 1.0, 0.0]): w.value = v
    return n([0.5, 0.5]).value
=== hint
`values = [sum((w * x for w, x in zip(neuron, values)), neuron[-1]).tanh() for neuron in layer]`. The last weight is the bias, and `zip` leaves it out by itself.
=== solution
from value import Value

class Net:
    def __init__(self, sizes: list[int], rng):
        self.layers = [[[Value(rng.uniform(-1, 1)) for _ in range(n_in + 1)] for _ in range(n_out)]
                       for n_in, n_out in zip(sizes, sizes[1:])]

    def __call__(self, inputs):
        values = list(inputs)
        for layer in self.layers:
            values = [sum((w * x for w, x in zip(neuron, values)), neuron[-1]).tanh() for neuron in layer]
        return values[0]

    def weights(self):
        return [w for layer in self.layers for neuron in layer for w in neuron]
```

## What you have now

A complete network that gives an answer for any input. The answer is useless so far, because the weights are random. But every `Value` in it remembers how it was used, so you can ask how each weight should change. That is all you need for learning.
