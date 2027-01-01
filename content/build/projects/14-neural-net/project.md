---
title: A neural network that learns
level: Small
summary: Build a small neural network and the method that lets it learn from its mistakes. PyTorch and every large model use the same idea, with more numbers and faster hardware.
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

## What you will build

A [[neural-network]] that learns to recognise spam from two numbers, how many capital letters a message has and how many links. Nobody writes a rule for it. It gets examples, and it finds the rule by itself.

You write everything, including the part that a library such as PyTorch normally hides. No library is used.

## Before you start

You should be comfortable with Python classes. The maths you need is addition and multiplication. Where slopes come up, the lesson explains them with numbers.

## How the lessons connect

The whole project is about one question: *the network gave a wrong answer, so how must its numbers change?*

1. **Record.** Numbers remember how they were calculated (lesson 1).
2. **Trace back.** Starting from the result, you find out how each number influenced it (lesson 2).
3. **Build.** You make a network from such numbers (lesson 3).
4. **Learn.** You repeat: measure the mistake, trace it back, change the numbers a little (lesson 4).
5. **Stop in time.** You notice when the network starts to memorise instead of learning (lesson 5).
6. **Use it.** You train the way professionals do, save the result, and use it on your own table (lessons 6 to 8).

## Why this matters at work

- **Fine-tuning.** Adapting a large model to your data uses the same loop, only with trained numbers at the start instead of random ones.
- **Search.** The models that turn text into vectors or sort search results are trained this way.
- **Ordinary business data.** Fraud, churn and prices are often predicted by small models, which are cheap and fast.

## In production

People use PyTorch or JAX on graphics cards, and tree-based methods such as XGBoost for tables, where those often do better than neural networks. When someone shows you a training run, ask for two curves side by side: the loss on the training data and on the validation data. Lesson 5 explains why one alone says little.

What goes wrong most often:

- **The training explodes.** One strange batch sends the numbers to `NaN`, "not a number", and hours of computing are lost.
- **The answer leaks into the training data.** Results look wonderful until the model meets real cases.
- **The input changes silently.** A column switches from cents to dollars, no error appears, and all predictions are wrong.
