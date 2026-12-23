---
title: Neurons into a network
stage: The parts that do the work
file: network.py
gives: A small network you can call like a function
prod: The shape `[2, 4, 1]` is written the same way everywhere: inputs, hidden neurons, outputs. "A 7B model" means this list of weights has 7 billion entries.
deep: neural-networks#Words you will hear | neural-networks#Keeping deep networks trainable
---
A **neuron** multiplies each input by a weight, adds everything and a **bias**, and bends the result with an activation. A **layer** is several neurons side by side reading the same inputs. A **network** feeds each layer into the next.

```build
=== task
Build the weights with random numbers from -1 to 1, one bias per neuron. Calling the network with a list of inputs returns one `Value`. `weights()` returns all adjustable numbers in one list.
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
