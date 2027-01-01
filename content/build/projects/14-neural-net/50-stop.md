---
title: Overfitting: know when to stop training
stage: The parts that do the work
file: stopping.py
gives: Training that stops at the right moment
prod: This is **early stopping**, and the setting is usually called `patience`. Hosted fine-tuning tools draw training loss and validation loss on one chart. When the two lines start to separate, stop and keep the best checkpoint.
deep: machine-learning#Bias, variance, and reading two numbers | fine-tuning#Reading the curves
---
If you train long enough, the loss on your examples gets close to zero. That sounds perfect. But a network with enough weights can reach it by **memorising** every example, including the strange ones and the typing mistakes. Then it knows your examples and nothing else. This is called [[overfitting]].

## Test on examples it has never seen

You cannot see overfitting in the training loss. So you keep some examples aside and never train on them. This is the **validation set**. After every step, you also measure the loss there. A typical run looks like this:

| Step | Training loss | Validation loss | |
|---|---|---|---|
| 1 | 0.90 | 0.92 | both fall: it learns |
| 2 | 0.50 | 0.55 | |
| 3 | 0.30 | 0.41 | the best moment |
| 4 | 0.18 | 0.46 | they part ways: it starts to memorise |
| 5 | 0.09 | 0.58 | |

The model from step 3 is the one you want, although the training loss went on improving.

## Patience

Real curves wobble. If you stopped at the first rise, you would often stop too early. So you accept a few steps without improvement before you give up. Their number is called `patience`. The procedure is known as **early stopping**.

To do that, you remember the **position** of the best value so far. `enumerate` gives you both position and value:

```python
losses = [5, 3, 3.1, 2, 4]
best = 0
for i, loss in enumerate(losses):
    if loss < losses[best]:
        best = i
    print(f"step {i}: loss {loss}, best so far at step {best}, {i - best} steps ago")
```

```output
step 0: loss 5, best so far at step 0, 0 steps ago
step 1: loss 3, best so far at step 1, 0 steps ago
step 2: loss 3.1, best so far at step 1, 1 steps ago
step 3: loss 2, best so far at step 3, 0 steps ago
step 4: loss 4, best so far at step 3, 1 steps ago
```

```predict
Q: The validation losses are `5, 3, 3.1, 2, 4, 5, 6` and patience is 3. Which step should be kept?
- Step 1, because step 2 was worse >> One bad step is a wobble. Patience is there to get past it.
+ Step 3, with a loss of 2 >> After it come three steps without improvement, so you stop and go back to it.
- Step 6, the last one >> It is the worst since the beginning.
```

```build
=== task
`best_step(val_losses, patience)` receives the validation loss after each step and returns the position of the step to keep.

Go through the losses and remember the position of the best one. Once `patience` steps have passed without a new best, stop looking, even if a better value would come later. You could not know that in a real run.
=== starter
def best_step(val_losses: list[float], patience: int = 3) -> int:
    return len(val_losses) - 1
=== lines
patience: int = 3 :: How many steps without improvement you accept.
return len( :: This always returns the last step. The best one is often earlier. Real training scripts save a copy of the model, a **checkpoint**, each time the validation loss improves.
=== check
Still improving :: best_step([5, 4, 3, 2]) == 3
Turns around :: best_step([5, 3, 2, 3, 4, 5, 6]) == 2
Survives a wobble :: best_step([5, 3, 3.1, 2, 4, 5, 6]) == 3
Gives up in time :: best_step([5, 2, 3, 3, 3, 1], patience=3) == 1 :: After three steps without improvement you stopped. You never saw the 1.
=== hint
Remember the index of the best so far. When `i - best >= patience`, stop looking.
=== solution
def best_step(val_losses: list[float], patience: int = 3) -> int:
    best = 0
    for i, loss in enumerate(val_losses):
        if loss < val_losses[best]:
            best = i
        elif i - best >= patience:
            break
    return best
```

## What you have now

You know the difference between learning and memorising, and how to see it. If someone tells you that their model is 99.8% right, your first question is now: *on which data?*

These five lessons contain the full method. The remaining three turn it into a tool you can use on real data, starting with a training loop that has all of this built in.

```play Two curves part ways
look :: The best moment to stop is where the second curve turns up again.
pick wobble = 3:A little noisy, 0:Perfectly clean, 10:Very noisy :: The data
pick patience = 5:Patient, 1:Stops at the first bad step, 15:Very patient :: Early stopping
===
from stopping import best_step
import view, random, math
r = random.Random(2)
seen = [math.exp(-i / 9) for i in range(50)]
held = [math.exp(-i / 9) + (i / 70) ** 1.6 + 0.12 + r.uniform(-1, 1) * wobble / 120 for i in range(50)]
view.curve([("Training loss", seen), ("Validation loss", held)], "", "steps")
k = best_step(held, patience)
view.figures([("Stop at step", k), ("Validation loss there", f"{held[k]:.2f}"), ("If you never stop", f"{held[-1]:.2f}", "bad")])
```

```work Marta, ML lead
"Training accuracy is 99.8%. Ship it?"
- "Yes, that's almost perfect." >> It is almost perfect at examples it has already seen. A lookup table scores 100%.
+ "What is it on held-out data?" >> The only number that says anything about tomorrow's messages. If it is 81%, this is [[overfitting]].
- "Train longer to reach 100%." >> That makes it worse where it counts.
```
