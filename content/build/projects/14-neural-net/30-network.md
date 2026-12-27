---
title: Neurons into a network
stage: The parts that do the work
file: network.py
gives: A small network you can call like a function
prod: Layer shapes like `[2, 4, 1]` follow the same convention across every framework: inputs, hidden neurons, then outputs. When people talk about a "7B model", they mean this flat list of weights and biases has 7 billion numbers.
deep: neural-networks#Words you will hear | neural-networks#Keeping deep networks trainable
---
Now that your `Value` numbers can track their own gradients, you can wire them together into a real neural network. A single **neuron** does something surprisingly simple: it takes a list of inputs, multiplies each one by a learned weight, adds them all up along with a **bias** (a fixed offset that lets the neuron shift its threshold away from zero), and passes the total through `tanh` to bend it into a smooth curve between -1 and 1.

One neuron on its own can only draw a simple boundary. Place several neurons side by side reading the same inputs and you have a **layer**, each neuron free to watch for a different pattern. Stack layers so the outputs of one become the inputs to the next, and a `[2, 4, 1]` network can combine four simple clues into one final decision.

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
