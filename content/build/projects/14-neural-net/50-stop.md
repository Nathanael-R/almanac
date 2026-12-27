---
title: Learned, or memorised?
stage: The parts that do the work
file: stopping.py
gives: Training that stops at the right moment
prod: This technique is called **early stopping**, controlled by a `patience` threshold. Hosted fine-tuning dashboards plot training loss next to validation loss so you can stop (and keep the best checkpoint) the moment those two curves part ways.
deep: machine-learning#Bias, variance, and reading two numbers | fine-tuning#Reading the curves
---
If you keep running the training loop long enough, the loss on your training examples will keep falling, sometimes all the way to nearly zero. That sounds like victory, yet a network with enough weights can simply memorise its training rows, quirks and typos included, instead of learning the underlying pattern. That trap is called [[overfitting]].

The only way to spot it is to hold back a **validation set** of examples the network never trains on, and measure its loss there after every step. Early on, both losses drop together; eventually, validation loss bottoms out and starts climbing even as training loss keeps falling. Because real validation curves wobble a little, you wait for a few unimproved steps in a row before calling time and rolling back to the best step you saw.

```build
=== task
`best_step` gets the validation loss after each step and returns the index at which to stop: the lowest value seen before `patience` steps in a row brought no improvement.
=== starter
def best_step(val_losses: list[float], patience: int = 3) -> int:
    return len(val_losses) - 1
=== lines
patience: int = 3 :: Validation loss wobbles. Stopping at the first rise is too nervous, and waiting for ever wastes money. Patience is how many bad steps in a row you accept.
return len( :: "The last one" is what you get if you do nothing. The best model is often an earlier one, so training scripts save a copy each time the validation loss improves. That copy is a **checkpoint**.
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
