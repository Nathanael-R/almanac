---
title: Attention, by hand
level: Medium
summary: Every modern language model is built from the same block, and at its heart is attention. You build it with numbers small enough to check by hand, and end with a complete GPT that you can read from top to bottom.
teaches: Queries, keys and values, causal masks, positions, transformer blocks, KV cache
milestones: The parts that do the work :: Attention works on numbers you can check | The working program :: A complete GPT runs, slow and fast, and you can size any model
run: python run.py
---
```play Who looks at whom?
select last = tired, wide :: The sentence ends with
check mask = off :: Words may only look back
===
from selfattend import weights
from tinywords import vectors
import view
text = f"the animal did not cross the street because it was too {last}"
ws = text.split(); w = weights(vectors(text), causal=mask)
keep = [1, 6, 8, 11]  # animal, street, it, and the last word
view.grid([[w[i][j] for j in keep] for i in keep], [ws[j] for j in keep], [ws[i] for i in keep], "Each row: where this word looks")
view.say(f"“{last}” looks at the {ws[max((1, 6), key=lambda j: w[11][j])]}. “It” cannot decide yet: only in a second layer, after “{last}” has passed on what it found, would it know. The vectors are hand-made here and learned in a real model.")
```

## What you will build

GPT, Claude and Llama are all [[transformer|transformers]]. You build a small one in plain Python: it takes words, turns them into numbers, passes them through several layers, and chooses the next word. It is untrained, so it writes nonsense. But the machinery is complete, and the same as in the large models.

## Before you start

You should be comfortable with nested lists. **Neural network** explains layers and weights, and **Language model** explains why a model predicts the next word. Do both first if those ideas are new to you.

There is some arithmetic, but only adding, multiplying and one square root. Take your time with the first two lessons, because all the others are built on them.

## How the lessons connect

1. **One lookup.** How a word fetches information from other words (lesson 1).
2. **A whole text.** Every word looks back at the ones before it (lesson 2), with several questions at once (lesson 3).
3. **One layer.** Add word order, and a small network after the attention (lesson 4).
4. **Make it fast.** Do not calculate anything twice (lesson 5).
5. **The complete model.** Learned tables (lesson 6), the whole GPT (lesson 7), and a calculator that tells you how much memory any model needs (lesson 8).

## Why this matters at work

Hardly any AI engineer writes attention code. But whoever has built it once can read a model's data sheet, and explain things that seem strange from outside: why long conversations get slow, why output costs more than input, and why a graphics card runs out of memory although the model fits.

## In production

Real systems use PyTorch, and servers such as vLLM, which calculate the same on thousands of processors at once. Newer models save memory by sharing keys between heads, or save time by looking at only part of the text. The sums are the ones you build here.

What goes wrong most often:

- **Only the weights are counted.** The memory for open conversations is forgotten, and the server stops at the tenth user.
- **A wrong or missing mask.** The model sees words it should not see. The training looks excellent, and the model is useless.
- **Shapes are mixed up.** Two dimensions are swapped, the sums still work, and the result is wrong without any error message.
