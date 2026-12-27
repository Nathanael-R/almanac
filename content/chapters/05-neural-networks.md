---
title: Neural networks from scratch
part: Foundations
minutes: 14
summary: Train a small network by hand once, and the rest of the field stops being magic.
book: 7:319-325
terms: backpropagation trainable parameters gradient training memory
---
## One neuron

A neuron multiplies its inputs by weights, adds a bias, and passes the result through a bend such as ReLU (negative becomes zero). Without the bend, stacked layers collapse into a single straight line. With it, enough neurons can approximate almost any function.

```flow One training step
Forward | compute a prediction -> Loss | measure how wrong -> Backward | find each weight's slope -> Update | nudge every weight
```

## Train one

This network learns XOR, which no single straight line can solve. Every gradient is written out, so you can see that backpropagation is the chain rule and some bookkeeping.

```python run A two-layer network with no libraries
import math, random
random.seed(1)
data = [((0, 0), 0), ((0, 1), 1), ((1, 0), 1), ((1, 1), 0)]
H = 4
w = [[random.uniform(-1, 1) for _ in range(2)] for _ in range(H)]
b = [0.0] * H
v = [random.uniform(-1, 1) for _ in range(H)]
c, lr = 0.0, 0.5

def forward(x):
    h = [math.tanh(w[i][0] * x[0] + w[i][1] * x[1] + b[i]) for i in range(H)]
    z = sum(v[i] * h[i] for i in range(H)) + c
    return h, 1 / (1 + math.exp(-z))

for step in range(3001):
    loss = 0
    for x, y in data:
        h, p = forward(x)
        loss -= math.log(p if y else 1 - p)
        dz = p - y                               # slope of loss at the output
        for i in range(H):
            dh = dz * v[i] * (1 - h[i] ** 2)     # chain rule back through tanh
            v[i] -= lr * dz * h[i]
            for j in range(2):
                w[i][j] -= lr * dh * x[j]
            b[i] -= lr * dh
        c -= lr * dz
    if step % 1000 == 0:
        print(f"step {step:4d}  loss {loss / 4:.4f}")
print([round(forward(x)[1], 2) for x, _ in data])
```

Set `H = 1` and run it again. One hidden neuron cannot solve it. Then try `lr = 50` and watch training fall apart with a crash: the network becomes so certain and so wrong that it asks for `log(0)`.

## Words you will hear

| Term | Meaning |
|---|---|
| Parameters | The weights. "8B" means 8 billion |
| Epoch | One pass over the data |
| Batch | Examples processed before one update |
| Learning rate | Step size. Too big diverges, too small crawls |
| Optimiser (AdamW) | Update rule that adapts the step per weight |
| Checkpoint | Saved weights, so a crash does not cost a week |

## Why training needs far more memory than using

To use a network you keep the weights. To train it with Adam you also keep a gradient and two running averages per weight, plus the intermediate results needed for the backward pass. In 16-bit weights with 32-bit optimiser state, an 8B model needs about 16 GB to load and well over 80 GB to train in full. That gap is why LoRA exists.

## The same thing in PyTorch

```python What you would write at work
import torch
model = torch.nn.Sequential(torch.nn.Linear(2, 4), torch.nn.Tanh(), torch.nn.Linear(4, 1))
opt = torch.optim.AdamW(model.parameters(), lr=0.05)
x = torch.tensor([[0., 0.], [0., 1.], [1., 0.], [1., 1.]])
y = torch.tensor([[0.], [1.], [1.], [0.]])
for _ in range(1000):
    loss = torch.nn.functional.binary_cross_entropy_with_logits(model(x), y)
    opt.zero_grad()   # forgetting this adds up old gradients
    loss.backward()   # everything you did by hand
    opt.step()
```

## Backpropagation, one number at a time

Take one weight, one input and a squared error: `prediction = w × x`, `loss = (prediction − y)²`. With `w = 2`, `x = 3`, `y = 10`:

1. Forward: prediction is 6, loss is 16.
2. How does the loss react to the prediction? `2 × (6 − 10) = −8`. A higher prediction lowers the loss.
3. How does the prediction react to `w`? By `x`, so 3.
4. Multiply: `−8 × 3 = −24`. The slope is steep and negative, so increase `w`.
5. With a learning rate of 0.01: `w = 2 + 0.24 = 2.24`. The new prediction is 6.72, and the loss drops to 10.8.

A network is this, chained through many layers and done for billions of weights in one sweep from back to front. The sweep reuses the results of the layer behind it, which is why training costs only a few times more than a forward pass, not billions of times more.

## Build the engine yourself

This is what PyTorch does under the name *autograd*: every operation remembers its inputs and how to send a slope back to them.

```python run A tiny autograd
class Value:
    def __init__(self, data, parents=(), back=lambda: None):
        self.data, self.grad, self.parents, self.back = data, 0.0, parents, back
    def __add__(self, o):
        out = Value(self.data + o.data, (self, o))
        def back(): self.grad += out.grad; o.grad += out.grad
        out.back = back; return out
    def __mul__(self, o):
        out = Value(self.data * o.data, (self, o))
        def back(): self.grad += o.data * out.grad; o.grad += self.data * out.grad
        out.back = back; return out
    def backward(self):
        order, seen = [], set()
        def visit(v):
            if v not in seen:
                seen.add(v); [visit(p) for p in v.parents]; order.append(v)
        visit(self); self.grad = 1.0
        for v in reversed(order): v.back()

w, x, minus_y = Value(2.0), Value(3.0), Value(-10.0)
error = w * x + minus_y
loss = error * error
loss.backward()
print("loss", loss.data, " slope for w", w.grad)

# Check it the slow way: nudge w and see what happens
f = lambda w: (w * 3 - 10) ** 2
print("by nudging:", round((f(2 + 1e-5) - f(2 - 1e-5)) / 2e-5, 4))
```

Look at the `+=` in each `back`. `error` is used twice, so its slope arrives in two parts that must be added. That is also why PyTorch needs `zero_grad()`: slopes add up until you clear them.

```note contexttrace From scalar autograd to early stopping
In **Neural net**, you build this entire engine across five focused modules. `value.py` implements `Value` (including `tanh`) to record parents and local slopes, while `backward.py` (`backward`) walks the graph in reverse topological order and accumulates gradients with `+=`. `network.py` (`Net`) wires `Value` weights into layers, `training.py` (`train`) zeroes gradients before each update, and `stopping.py` (`best_step`) halts once validation loss stops improving for `patience` steps, the exact early-stopping rule wired into mini-batch `fit` in `fitting.py`.
```

## Mini-batches

Computing the slope on all data is accurate and slow. On one example it is fast and jumpy. A batch of 8 to a few thousand is the compromise, and its size is mostly set by memory. When memory is short, **gradient accumulation** runs several small batches before one update, which gives nearly the same result as a large batch at the price of time.

## The learning rate over time

Most recipes *warm up* from near zero over the first few percent of steps, since early slopes are wild, then decay towards the end to settle. If you change only one setting in a training run, change this one.

| The loss curve… | Usually means |
|---|---|
| Falls smoothly, then flattens | Healthy |
| Falls very slowly in a straight line | Learning rate too low |
| Jumps around or shoots up | Learning rate too high, or bad batches |
| Is flat from the start | Slopes are not arriving: wrong labels, frozen weights, a missing `backward()` |
| Falls in training, rises in validation | Overfitting: stop, use the earlier checkpoint |

## Keeping deep networks trainable

- **Residual connections** give slopes a direct path to early layers.
- **Normalisation** (LayerNorm, RMSNorm) keeps numbers in a sensible range between layers.
- **Sensible starting weights** stop signals from vanishing or exploding on step one.
- **Dropout** switches off random units while training, to discourage memorising. It must be off in use: that is what `model.eval()` is for, and forgetting it is a classic bug.
- **Gradient clipping** limits the size of one update, so a single strange batch cannot ruin a run.

```note pitfall Serving in training mode causes jitter and OOM crashes
If you deploy a PyTorch encoder or classifier without calling `model.eval()` and wrapping inference in `torch.no_grad()`, two things break at once. Active dropout randomly zeroes activations, so identical requests return different scores and silently ruin caching or evals. Meanwhile, autograd stores every intermediate activation tensor for a backward pass that never arrives; a brief burst of 20 concurrent requests exhausts GPU memory and crashes the worker with CUDA OOM.
```

## Number formats

| Format | Bytes | Used for |
|---|---|---|
| float32 | 4 | Optimiser state, safe default |
| bfloat16 | 2 | Most training. Same range as float32, fewer digits |
| float16 | 2 | Older cards. Small range, so it overflows and needs loss scaling |
| int8, int4 | 1, 0.5 | Serving, after quantization |

Weights in GB ≈ billions of parameters × bytes each. A 70B model in bfloat16 is about 140 GB before a single user arrives.

```note production Eager PyTorch vs compiled and quantised serving
PyTorch eager mode is ideal for training and debugging, yet rarely the fastest way to serve models in production. For small encoders and classifiers, exporting to ONNX Runtime or enabling `torch.compile` typically cuts CPU/GPU latency by 2–5× with minimal effort. For large language models, avoid hand-rolled generation loops altogether: hand `bfloat16`, FP8, or INT4/AWQ weights to a dedicated engine like vLLM or SGLang for continuous batching and 3–8× higher throughput per GPU.
```

```quiz
Q: Why does a network need a non-linear function between layers?
- To make it faster
+ Without it, many layers are equivalent to one
- To keep weights positive
> A linear function of a linear function is still linear, so depth would add nothing.

Q: Loss suddenly becomes NaN during training. What do you check first?
+ The learning rate, then bad input data
- The number of epochs
- The size of the test set
> Exploding updates and broken inputs cause most NaNs. Lower the rate, clip gradients and inspect the batch that triggered it.

Q: Validation results differ each time you run the same trained PyTorch model on the same input. What is the likely cause?
+ The model is still in training mode, so dropout is active
- The learning rate is too high
- The optimiser was not saved
> Call `model.eval()` before using a model. Dropout randomly switches units off in training mode.

Q: You can only fit 4 examples in memory, but the recipe uses a batch of 32. What do you do?
- Reduce the learning rate to zero
+ Accumulate gradients over 8 small batches, then update
- Skip the backward pass
> The accumulated slope is close to that of the full batch. You pay in time instead of memory.
```
