---
title: A neural network that learns
level: Small
summary: Build the engine under every model: a number that remembers where it came from, a network of them, and a loop that makes it less wrong. PyTorch is this, faster.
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

## Where you meet it

- **Fine-tuning** a model is this loop with a better starting point. `learning_rate`, `epochs` and `batch_size` in every config file are the dials from step 4.
- **Embedding models, rerankers and classifiers** are all trained like this.
- **Fraud, spam and churn models** in most companies are small networks or trees, not LLMs, and they earn their keep.

## If you join a team that uses it

You will see PyTorch: `loss.backward()` is your step 2 and `optimizer.step()` is your step 4. Ask to see the loss curves for training **and** validation data. If only one is shown, the most important question has not been asked.
