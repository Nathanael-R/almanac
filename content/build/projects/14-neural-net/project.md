---
title: A neural network that learns
level: Small
summary: Build the learning engine inside every modern AI model: a value that tracks its own math history, a small network of neurons, and a training loop that nudges weights toward better answers. PyTorch is this same idea, scaled up on GPUs.
teaches: Neurons, loss, backpropagation, gradient descent, overfitting
milestones: The parts that do the work :: It learns by itself from examples | The working program :: You train on your own table of numbers and use the result
run: python run.py
---
```play Train it on “spam or not”
look :: Too small a step gets nowhere. Too large a step jumps over the goal.
range steps = 0 200 10 60 :: Training steps
pick rate = 0.5:Good, 0.05:Too small, 2:Too large :: Learning rate
===
from training import train
from network import Net
from messages import ROWS
import view, random
net = Net([2, 4, 1], random.Random(4))
losses = train(net, ROWS, steps, rate)
view.curve([("Loss", losses or [1])], "Loss: how wrong it is", "training steps")
right = sum((net([x1, x2]).value > 0) == (y > 0) for (x1, x2), y in ROWS)
view.figures([("Correct", f"{right} of {len(ROWS)}", "good" if right > 9 else "bad")])
```

## Where you see this in real products

Deep learning frameworks hide thousands of lines of GPU optimization, yet the fundamental loop you write here powers almost every trained model in industry:

- **Fine-tuning foundation models.** Adapting an open-weight LLM to your domain runs this exact forward-loss-backward-update cycle, just starting from pretrained weights instead of random ones. Every training config you will ever open still centers on `learning_rate`, `epochs`, and `batch_size`.
- **Search and ranking models.** The embedding models, cross-encoder rerankers, and lightweight classifiers that sit around LLMs in production are all trained with gradient descent on labeled examples.
- **Classical business ML.** High-volume systems for payment fraud, spam filtering, and churn prediction rarely need an LLM at all. Small neural networks and decision trees handle millions of events cheaply and reliably every day.

## What to look for on an engineering team

When you step into a PyTorch repository, everything maps straight back to the pieces you build in this project: `loss.backward()` is your automatic differentiation step, and `optimizer.step()` is your parameter update loop. Whenever someone shares a training run, ask to look at the **training and validation loss curves side by side**. A training curve that drops smoothly toward zero only proves the network can memorize its textbook; if the validation curve flattens or climbs back up, the model is overfitting and will disappoint real users the moment it ships.

## Production stack, trade-offs, and what blows up

The pure-Python scalar engine you build here computes gradients one number at a time; in production, teams run vectorized tensor graphs in `PyTorch` or `JAX` on GPUs, use `XGBoost`/`LightGBM` for tabular business data, and fine-tune LLMs with `LoRA` via `PEFT`, `Axolotl`, or `Unsloth`. The trade-off is capacity versus data and ops cost: gradient-boosted trees or small classifiers train in seconds on CPUs and beat deep nets on clean tables, whereas fine-tuning a neural model unlocks unstructured domains only if you have clean labels and disciplined evaluation.

- **Skipping gradient clipping and learning-rate warmup:** a single noisy batch sends weights to `NaN`, wasting hours of GPU spend before anyone notices a flatlined loss curve.
- **Leaking future or test features into training data:** validation loss looks miraculous offline, then accuracy collapses the day the model meets live production traffic.
- **Omitting input normalization or drift monitoring:** silent upstream schema or unit changes (cents becoming dollars) feed out-of-range numbers into fixed weights, skewing every prediction without raising an error.
