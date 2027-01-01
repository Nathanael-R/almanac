---
title: Fine-tune a model
level: Expert
summary: Instead of writing longer and longer instructions, you change the model itself. Starting the training is one line. Whether it helps is decided by everything around it, such as clean data, the right labels, a small adapter, and an honest comparison before and after.
teaches: Data leakage, chat templates, masked labels, LoRA, preference training, comparing before and after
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

## What you will build

A support team has a prompt that is now four pages long. "Be friendly. Be brief. Never apologise twice. Always say when." It works, more or less, and all four pages are paid for with each of the million requests per month.

Somebody says: "Let us fine-tune a model of our own." This can be a very good idea, or cost three months and change nothing. In this project you learn to tell the difference. You prepare data, train a small correction, judge the result honestly, and keep a way back.

The matrix that you train is only 8 × 8 numbers large, so it runs in seconds on your computer. The calculation is the same as in the large models.

## Before you start

You should know what a **loss** is, and that training means moving numbers a little in the right direction. **A tiny neural network** shows this. You need to have met matrices, tables of numbers.

## How the lessons connect

1. **The data** (lessons 1 and 2): separate it honestly, and bring it into the right form.
2. **The training** (lessons 3 and 4): a small correction next to a large model, and learning from comparisons.
3. **The judgement** (lesson 5): was it worth it?
4. **The program** (lessons 6 to 8): the real training file, a register of all models, and the whole life in four commands.

## Why this matters at work

The most important question comes before the first line of code: **what did our best prompt score on the same test?** Surprisingly often, nobody has measured it.

Fine-tuning pays off for a fixed style in a great many requests, or if a small, cheap model is to imitate a large one for one narrow task ([[distillation]]). It is the wrong tool for facts. They change, and a model does not forget.

And look after your data. Next year there will be a better base model, and your trained one will be out of date. A clean collection of examples will still be worth something.

## In production

Teams use `trl` and `peft` from Hugging Face, Unsloth or Axolotl, or a provider that does the training. They keep track of data and results in MLflow or Weights & Biases.

What goes wrong most often:

- **Leaks between training and test.** The result looks wonderful, until real customers arrive.
- **Forgetting.** The model has learned short support answers, and can no longer do anything else.
- **Nobody knows which data it was.** Half a year later, the training cannot be repeated.
