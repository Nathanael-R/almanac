---
title: Neural networks from scratch
part: Foundations
minutes: 17
summary: Train a small network by hand once, and the rest of the field stops being magic.
book: 7:319-325
terms: backpropagation trainable parameters gradient training memory
---
In [the last chapter](#/c/machine-learning) a small model learned sixteen weights, one for each number in its input. A language model learns billions, in exactly the same way. What changes is that the weights are arranged in layers. In this chapter you train such a network yourself, first with a pencil and then in a few lines of Python.

After this chapter you can:

- say what a neuron, a layer and a weight are
- follow one training step by hand: forward, loss, backward, update
- read a loss curve and guess what is wrong
- explain why training needs so much more memory than using

The programs are short, but dense. You do not have to be able to write them. Aim to point at each line and say which of the four steps it belongs to.

## One neuron

A **neuron** does three things. It multiplies each input by a **weight**, adds the results together with one more number (the **bias**), and passes the sum through a bend.

Take a neuron that decides whether to bring an umbrella. Its inputs are "clouds" and "wind", both from 0 to 1. The weights are 3 for clouds and 1 for wind, and the bias is −2. On a cloudy, calm day the sum is `3 × 1 + 1 × 0 − 2 = 1`. On a clear, windy day it is `0 + 1 − 2 = −1`. The weights say what matters, and the bias says how much has to come together before the neuron reacts.

The bend is called an **activation function**. The simplest is **ReLU**: negative numbers become zero, all others stay as they are. It looks unimportant, and without it nothing works. Multiplying and adding gives a straight line, and a straight line through a straight line is again a straight line. A hundred layers without a bend can do no more than one. With it, enough neurons can come close to almost any shape.

A **layer** is a row of neurons that all see the same inputs. A **network** is several layers, where each one reads the results of the one before.

Nobody sets the weights by hand. They start out random, and then this happens again and again:

```flow One training step
Forward | compute a prediction -> Loss | measure how wrong -> Backward | find each weight's slope -> Update | nudge every weight
```

The next section goes through these four steps with a single weight.

## Backpropagation, one number at a time

Take the smallest possible network: one input `x`, one weight `w`, and no bend. The prediction is `w × x`. We want it to be `y`, and we measure the mistake as `loss = (prediction − y)²`. Start with `w = 2`, `x = 3` and `y = 10`:

1. **Forward.** The prediction is `2 × 3 = 6`.
2. **Loss.** We wanted 10. The loss is `(6 − 10)² = 16`.
3. **Backward.** We ask how the loss changes if we turn `w` up a little. We answer in two parts:
   - How does the loss react to the prediction? For a square, it is twice the difference: `2 × (6 − 10) = −8`. The minus sign says that a higher prediction lowers the loss.
   - How does the prediction react to `w`? By `x`, which is 3.
   - Multiply the two: `−8 × 3 = −24`. This is the **gradient**, the slope for `w`.
4. **Update.** The slope is negative, so we increase `w`. We take a small step, with a **learning rate** of 0.01: `w = 2 + 0.01 × 24 = 2.24`.

Did it help? The new prediction is `2.24 × 3 = 6.72`, and the loss falls from 16 to 10.8. Do that a few dozen times and the prediction is 10.

Multiplying reactions along the way is called the **chain rule**. A network with many layers does the same with a longer chain: from the loss back to the last layer, from there to the one before, and so on to the front. That is **backpropagation**. Each layer reuses the result of the layer behind it, so the whole sweep costs only a few times more than one prediction, even with billions of weights.

## Train one

Now a network that solves a real, if tiny, problem. It is called **XOR**: the answer is 1 if exactly one of two inputs is 1. No straight line can separate the two answers, so a single neuron cannot do it. Two layers can.

The program has no libraries. Before you run it, look for the four steps:

- **Forward** is the function `forward`. `h` holds the results of four hidden neurons. They use the bend `tanh`, which squeezes any number into the range from −1 to 1. `p` is the prediction, a chance between 0 and 1.
- **Loss** is the line with `math.log`, the surprise you know from [the maths chapter](#/c/maths-you-use).
- **Backward** is `dz` and `dh`: first the slope at the output, then the slope at each hidden neuron, by the chain rule.
- **Update** is every line with `-= lr *`.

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

The loss falls from about 1.06 to almost nothing, and the last line shows the four predictions: 0, 1, 1, 0. That is XOR. Nobody told the network the rule.

Now try to break it, because that teaches more:

- Set `H = 1`. One hidden neuron is not enough, and the loss gets stuck.
- Set `lr = 50`. The steps are so large that they jump across the valley. The network becomes so certain and so wrong that it asks for the logarithm of zero, and the program crashes.

## Build the engine yourself

In the last program somebody had to work out every slope by hand. For four neurons that is a page of algebra. For a large model it is impossible, so it is done automatically, by a method called **autograd**.

The idea is simple. Every operation remembers where its inputs came from, and how to send a slope back to them. For `a + b`, the slope goes to both unchanged. For `a × b`, `a` gets the slope times `b`, and `b` gets the slope times `a`. When the calculation is finished, you walk back through it in reverse order.

The program below has a class `Value` that does this for `+` and `×`. It then repeats our example from before: `w = 2`, `x = 3`, `y = 10`. Which slope do you expect for `w`?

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

It is −24, as you calculated by hand. The last line checks it in another way: it moves `w` by a tiny amount and looks at how much the loss changes. That is slow, but it cannot be wrong in the same way, so it is a good test for every piece of gradient code.

Look at the `+=` in each `back`. `error` is used twice in `error * error`, so its slope arrives in two parts, and they must be added. Remember this for the next section.

```note contexttrace From scalar autograd to early stopping
In **Neural net**, you build this entire engine across five focused modules. `value.py` implements `Value` (including `tanh`) to record parents and local slopes, while `backward.py` (`backward`) walks the graph in reverse topological order and accumulates gradients with `+=`. `network.py` (`Net`) wires `Value` weights into layers, `training.py` (`train`) zeroes gradients before each update, and `stopping.py` (`best_step`) halts once validation loss stops improving for `patience` steps, the exact early-stopping rule wired into mini-batch `fit` in `fitting.py`.
```

## The same thing in PyTorch

**PyTorch** is the library most people use. It contains the engine you have just seen, for whole matrices and on graphics cards. Here is the XOR network again:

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

You can recognise all of it. `Sequential` describes the layers. `loss.backward()` does everything you did by hand. `opt.step()` updates the weights.

`opt.zero_grad()` is the line beginners forget. Slopes are added up, as you saw with `+=`, and PyTorch does not clear them by itself. Without this line, every step also contains the slopes of all steps before it, and training behaves strangely without any error message.

This program needs PyTorch on your own computer. It does not run in the browser.

## Words you will hear

You have now met everything in a training run. Here are the names under which it appears in papers, logs and conversations:

| Term | Meaning |
|---|---|
| Parameters | The weights. "8B" means 8 billion |
| Epoch | One pass over the data |
| Batch | Examples processed before one update |
| Learning rate | Step size. Too big diverges, too small crawls |
| Optimiser (AdamW) | Update rule that adapts the step per weight |
| Checkpoint | Saved weights, so a crash does not cost a week |

**Loss**, **gradient** and **layer** you already know. Two pairs are often confused. An *epoch* is one pass over all the data, and a *batch* is the small group of examples used for one update, so there are many batches in an epoch. And *parameters* are learned, while settings that you choose, such as the learning rate, are called **hyperparameters**.

## Mini-batches

In the XOR program, the weights changed after every single example. There are other ways, and the choice matters for speed and memory.

- **All the data for one update.** The direction is accurate, but each step takes very long.
- **One example for each update.** The steps are quick, and they stagger, because one example may point in an odd direction.
- **A batch** of 8 to a few thousand examples. This is the compromise everybody uses.

In practice, memory sets the limit. If a recipe asks for a batch of 32 and only 4 examples fit, use **gradient accumulation**: calculate the slopes for 4 examples, keep them, do the next 4, and update the weights after the eighth round. The `+=` from before is what makes that possible. The result is nearly the same as with a batch of 32. It only takes longer.

## The learning rate over time

The learning rate is the size of a step. If you change only one setting in a training run, change this one.

It usually does not stay the same. At the beginning the weights are random and the slopes are wild, so most recipes start near zero and increase the rate over the first few percent of the steps. That is called **warm-up**. Towards the end it goes down again, so that the model settles instead of jumping around the best point.

How do you know whether you chose well? By looking at the loss curve. Learn these five shapes, and you can diagnose most runs at a glance:

| The loss curve… | Usually means |
|---|---|
| Falls smoothly, then flattens | Healthy |
| Falls very slowly in a straight line | Learning rate too low |
| Jumps around or shoots up | Learning rate too high, or bad batches |
| Is flat from the start | Slopes are not arriving: wrong labels, frozen weights, a missing `backward()` |
| Falls in training, rises in validation | Overfitting: stop, use the earlier checkpoint |

The last row should look familiar. It is the overfitting from [the last chapter](#/c/machine-learning): the model gets better on what it knows, and worse on everything else.

## Keeping deep networks trainable

Stacking many layers creates a new problem. The slope is multiplied at every layer on its way back. Multiply by 0.5 fifty times and nothing is left. Multiply by 1.5 fifty times and it is enormous. Early layers then learn nothing, or are thrown about. These tricks prevent it, and you will find all of them in a language model:

- **Residual connections** add a layer's input to its output. The slope gets a direct path to the early layers.
- **Normalisation** (LayerNorm, RMSNorm) keeps the numbers between layers in a sensible range.
- **Sensible starting weights** keep signals from vanishing or exploding on the first step.
- **Gradient clipping** limits the size of one update, so that a single strange batch cannot ruin a run.

One more trick has another purpose. **Dropout** switches off random neurons during training, so that the network cannot rely on a few of them. It discourages memorising. In use it must be off, and `model.eval()` does that. Forgetting it is a classic mistake:

```note pitfall Serving in training mode causes jitter and OOM crashes
If you deploy a PyTorch encoder or classifier without calling `model.eval()` and wrapping inference in `torch.no_grad()`, two things break at once. Active dropout randomly zeroes activations, so identical requests return different scores and silently ruin caching or evals. Meanwhile, autograd stores every intermediate activation tensor for a backward pass that never arrives; a brief burst of 20 concurrent requests exhausts GPU memory and crashes the worker with CUDA OOM.
```

## Why training needs far more memory than using

Take a model with 8 billion parameters, stored with 2 bytes each. To use it, you load the weights: 16 GB. That fits on one good graphics card.

To train it, you need more for every single weight:

- its **gradient**, the slope from the backward pass
- two **running averages**, which the usual update rule (Adam) keeps to choose a good step size for each weight
- all **intermediate results** of the forward pass, because the backward pass needs them

Together that is well over 80 GB, for the same model. This gap is the reason why few people train all the weights of a large model. In [the chapter on fine-tuning](#/c/fine-tuning) you will meet **LoRA**, which trains only a small addition and leaves the rest alone.

## Number formats

The calculation above said "2 bytes each". Where does that come from? A weight is a number, and you can store a number with more or fewer digits:

| Format | Bytes | Used for |
|---|---|---|
| float32 | 4 | Optimiser state, safe default |
| bfloat16 | 2 | Most training. Same range as float32, fewer digits |
| float16 | 2 | Older cards. Small range, so it overflows and needs loss scaling |
| int8, int4 | 1, 0.5 | Serving, after quantization |

From this follows a sum you will do often: **memory in GB ≈ billions of parameters × bytes for each.** A model with 70 billion parameters in bfloat16 takes about 140 GB, before a single user arrives. With int4 it takes about 35 GB.

Fewer digits mean less memory and more speed, and some loss of quality. Storing a finished model with fewer digits is called **quantization**. It works surprisingly well, because a network does not depend on any one weight being exact.

```note production Eager PyTorch vs compiled and quantised serving
PyTorch eager mode is ideal for training and debugging, yet rarely the fastest way to serve models in production. For small encoders and classifiers, exporting to ONNX Runtime or enabling `torch.compile` typically cuts CPU/GPU latency by 2–5× with minimal effort. For large language models, avoid hand-rolled generation loops altogether: hand `bfloat16`, FP8, or INT4/AWQ weights to a dedicated engine like vLLM or SGLang for continuous batching and 3–8× higher throughput per GPU.
```

## What to remember

- A neuron multiplies, adds and bends. Without the bend, many layers are no better than one.
- Training repeats four steps: forward, loss, backward, update.
- Backpropagation multiplies reactions from back to front. Autograd does it for you.
- The learning rate is the setting that matters most, and the loss curve tells you whether it is right.
- Training needs several times the memory of using. Memory in GB is about billions of parameters times bytes.

You can now train a network on numbers. Text is not made of numbers, so [the next chapter](#/c/tokens) shows how it is cut up. To build this chapter yourself, piece by piece, take [the neural network project](#/b/neural-net).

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
