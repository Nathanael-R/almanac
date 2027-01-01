---
title: Image maker
level: Medium
summary: Take a picture that is nothing but noise, remove a little of it, again and again, and in the end there is a drawing. You build this process yourself, with all the controls people know from image tools, down to a real PNG file.
teaches: Diffusion, noise schedules, denoising, seeds, guidance, latents, inpainting, provenance, copying checks
milestones: The parts that do the work :: Noise in, picture out, in the direction you ask for | The working program :: Words become a PNG file that says how it was made
run: python run.py
---
```play Noise becomes a picture
look :: Same seed, same picture. Change the seed for another one, and turn the steps down to 1 to see why models take several.
select want = box, cross, stripes, corner :: Make a
range seed = 1 12 1 3 :: Seed
pick steps = 1:1 step, 3:3 steps, 12:12 steps :: Steps
===
from album import show
from sampler import make
path = make(want, seed, int(steps), keep_all=True)
show(path[0], "Pure noise"); show(path[len(path) // 2], "Halfway"); show(path[-1], "The result")
```

## What you will build

A program that gets the words "a box" and draws a box. The pictures are only 8 by 8 dots, and it knows four kinds of shapes: boxes, crosses, stripes and corners. But it works like Stable Diffusion or Midjourney, and has the same controls: seed, steps, guidance, negative prompt. You will know what they really do.

## Before you start

You need lists and a little arithmetic with square roots. Softmax from **Attention, by hand** appears again, and is explained once more. Do not be put off by the formulas. Each of them is worked through with numbers.

## How the lessons connect

1. **The principle.** Add noise in exact amounts (lesson 1), guess what was underneath (lesson 2), and work your way out step by step (lesson 3).
2. **The controls.** Pull the picture towards your words (lesson 4), and save work with a smaller version (lesson 5).
3. **Editing.** Change only one part of a picture (lesson 6).
4. **A product.** Write a file that says where it comes from (lesson 7), check the results (lesson 8), and make every picture repeatable (lesson 9).

## Why this matters at work

Shops replace the background of product photos, agencies try out ideas, and teams create training pictures for rare situations. Hardly anybody trains such a model themselves. The daily work is to run one reliably. Long jobs must not block a website, results have to be checked, and it must be possible to say how a picture was made.

Ask in such a team: can we make last month's picture again? If the answer is no, somebody forgot to save the seed and the settings.

## In production

Teams rent the service of a provider, or run open models such as Flux on their own graphics cards. The first is simple. The second is cheaper for large amounts, and the pictures stay in the company.

What goes wrong most often:

- **The website waits for the picture.** It takes ten seconds, all connections are busy, and other pages stop working too.
- **The settings are not saved.** After an update, the same words give a different picture.
- **Nobody checks the results.** A well-known character or a trademark appears in the shop.
