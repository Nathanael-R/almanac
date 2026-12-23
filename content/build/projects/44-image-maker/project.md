---
title: Image maker
level: Medium
summary: Start with pure noise, take the noise away in steps, and a picture appears. Build the idea behind image models by hand, down to a real PNG file.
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

## Where you meet it

- **Midjourney, Stable Diffusion, Flux** and many others use this idea or a close relative. Some newer models make pictures token by token, like text.
- **In products**: product photos with another background, drafts for adverts, removing a stain from a scan, pictures for training other models. Video and sound are made in similar ways.

## If you join a team that uses it

You will rarely train such a model. You will run it: as a **job** in a queue, with seeds and settings written down, a check on what goes in and comes out, and a label that says the picture is artificial. Ask how a picture from last month could be made again. If nobody can, the settings are not being saved.
