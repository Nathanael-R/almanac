---
title: Fine-tune a model
level: Expert
summary: Change the model itself instead of the prompt. The training call is one line. What decides success is around it: honest data, knowing what is trained, and proof that it got better.
teaches: Data leakage, chat templates, loss masking, LoRA, preference training, before and after
milestones: The parts that do the work :: You can prepare data, train and judge | The working program :: Every model is registered, and going back takes one command
run: python run.py
brief: tune-and-serve
---
```play LoRA in one picture
look :: How few numbers are enough? Compare the count with the full table.
pick rank = 2:2, 1:1, 4:4, 8:8 :: Rank
range steps = 0 400 10 200 :: Training steps
===
from lora import new_adapter, train_adapter, apply_adapter, count_parameters
from target import WANTED, FROZEN
import view
a = train_adapter(new_adapter(8, 8, rank), FROZEN, WANTED, steps)
now = apply_adapter(FROZEN, a)
err = sum((x - y) ** 2 for r, s in zip(now, WANTED) for x, y in zip(r, s)) ** .5
start = sum((x - y) ** 2 for r, s in zip(FROZEN, WANTED) for x, y in zip(r, s)) ** .5
view.bars([("Before", 1, "100%"), ("After", err / start, f"{err / start:.0%}", "good" if err / start < .2 else "bad")], "Distance from what we want")
view.figures([("Numbers trained", count_parameters(8, 8, rank)), ("In the full matrix", 64)])
view.say("On this tiny matrix LoRA saves little. On a real 4096 × 4096 matrix, rank 8 trains 0.4% of the numbers.")
```

## Where you meet it

- **A fixed style or format** at large volume, where a long prompt costs too much.
- **A small model that copies a large one** on one narrow task. This is the most common good reason: [[distillation]].
- **Tools**: Hugging Face `trl` and `peft`, Unsloth, Axolotl, or the tuning page of a provider.

## If you join a team that uses it

Ask what the best **prompt** scored on the same test set. If nobody knows, tuning started too early. Then ask where the training data is and whether the run can be repeated. The model file will be out of date in a year. The data will not.
