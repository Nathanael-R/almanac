---
title: Image maker
level: Medium
summary: Start with pure random static, remove a slice of noise step by step, and watch a coherent image emerge. Build the core diffusion mechanics by hand (including seeds, guidance, inpainting, and provenance), right down to a real PNG file.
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

## Where you see this in real products

Iterative denoising is one of the most creative ideas in modern AI, and its engineering patterns stretch well beyond making pretty pictures:

- **Image, video, and audio generators.** Tools like Midjourney, Stable Diffusion, and Flux all build on diffusion or closely related flow-matching schedules, and modern video and music generators apply the same step-by-step refinement across time as well as space. (Some newer multimodal models also generate images autoregressively, token by token, much like text.)
- **Everyday product workflows.** E-commerce teams swap messy product photo backgrounds, design teams generate ad concepts and variations, document pipelines clean stains off scanned pages through inpainting, and ML teams synthesize edge-case training images when real photos are scarce.

## What to look for on an engineering team

Outside of frontier research labs, you will rarely train an image generator from scratch. Instead, your job is operating it reliably: running generation as an **asynchronous job queue** so slow GPU calls never block web requests, screening both prompts and generated outputs for safety and copyright copying, and attaching provenance metadata that records how an asset was created. A sharp diagnostic question to ask any team is: *if we need to reproduce an image we generated last month, can we?* If the answer is no, they are not logging the random seed, model version, guidance scale, and step count alongside each asset.

## Production stack, trade-offs, and what blows up

The pure-Python pixel denoiser you build here strips diffusion down to its math; in production, teams run **Diffusers**, **ComfyUI** pipelines, or **TensorRT**-compiled Flux and SDXL checkpoints on GPU clusters (Modal, Replicate, RunPod), or call managed APIs like **OpenAI Image**, **Black Forest Labs**, and **Google Imagen**. Managed APIs eliminate cold starts, VRAM tuning, and safety-classifier maintenance, while self-hosting wins on per-image cost at scale, custom LoRA styles, and strict data residency when customer assets cannot leave your VPC.

- **Running generation synchronously in web workers:** A 12-second GPU render holds open HTTP threads, exhausts connection pools, and cascades into 504 timeouts across unrelated endpoints.
- **Skipping seed, guidance, and checkpoint pinning:** Updating a minor scheduler or model revision silently shifts brand colors and layouts, making last month's approved campaign assets impossible to reproduce.
- **Weak output screening and missing C2PA provenance:** One memorized trademark, copyrighted character, or NSFW artifact slipping into a public catalog triggers legal takedowns and platform bans.
