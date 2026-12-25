---
title: Making pictures
part: Working with models
minutes: 12
summary: How noise becomes a picture, what the settings do, and what a product around an image model needs.
book: 1:9-12; 2:49-56
terms: diffusion image generation multimodal foundation models modalities
---
## Noise in, picture out

Nobody can write down the rules for "a dog on a beach". But everybody can ruin a photo of one: add noise until nothing is left. A network then learns the way back. Given a noisy picture, say what it looked like before. Repeat that from pure noise, and a picture appears that never existed. This is [[diffusion]].

```flow From words to a picture
Your words | turned into numbers -> Noise | from the seed -> Clean a little | 4 to 50 times -> Unfold | small to full size -> Picture | checked and labelled
```

There are relatives. **Flow matching** learns a straighter way from noise to picture and needs fewer steps. Some models make pictures from **tokens**, one after another, like text. These tend to be good at following long instructions and at writing words into the picture.

## The network only cleans

It never sees a blank page. In each step it receives the noisy picture, the noise level and your words, and answers with a guess of the clean version. In the first steps, it decides the large things: where is the horizon? In the last ones, the small things: fur, letters, light.

That explains much of what you see. Hands and small text go wrong because they are details decided late, in a small space. Counting goes wrong because nothing in the process counts.

## Steps, seeds and speed

- **Steps**: how often it cleans. More is better up to a point, then only slower.
- **[[seed]]**: the start noise. Same seed, settings and model version give the same picture, or nearly the same on other hardware.
- **Size**: twice the width and height means four times the work or more.
- **Distilled models** are trained to do in 1 to 8 steps what took 30.

```python run What a picture costs in seconds
def seconds(side, steps, per_step_at_1024=0.12, guidance=True, fold=8):
    work = (side / 1024) ** 2
    return steps * per_step_at_1024 * work * (2 if guidance else 1)
for name, side, steps, g in (("draft", 512, 8, False), ("normal", 1024, 30, True), ("poster", 2048, 30, True), ("distilled", 1024, 4, False)):
    s = seconds(side, steps, guidance=g)
    print(f"{name:10} {side}px {steps:2} steps  {s:6.2f} s   {3600 / s:7,.0f} pictures per GPU hour")
```

The time per step is made up. Measure your own, then use the same calculation.

## Following your words

[[guidance]] asks the network twice per step, with and without your words, and goes further in the direction of the difference. Low values look natural and ignore half of the request. High values obey and look overcooked. A **negative prompt** replaces "without your words" by "what I do not want".

When words are not enough, give it something to hold on to:

| You have | Method |
|---|---|
| A sketch, a pose, a depth map | A control network |
| A picture whose style you want | A reference picture |
| Twenty photos of your product | A small [[lora]] adapter |
| An existing picture to change | Editing, or inpainting with a mask |

```note production Managed image APIs vs self-hosted Flux and SDXL
Hosted image APIs (`GPT Image`, `Imagen`, `Flux API`, `Ideogram`, `Fal.ai`) remove GPU cold-start headaches, bundle safety moderation and C2PA metadata, and bill strictly per render — ideal for spiky or moderate traffic. Self-hosting open-weights pipelines (`Flux` or `SDXL` via `Diffusers` or headless `ComfyUI` workers on `Modal` or `RunPod`) pays off when you need custom product LoRAs, ControlNet layout locking, or tens of thousands of daily renders where GPU-hour pricing beats per-image fees.
```

## Why it happens in a small space

A picture of 1024 × 1024 dots has three million numbers. So an *autoencoder* first folds it into a much smaller form, the **latent**, and the cleaning happens there. It makes the process affordable, and it is why fine print suffers.

## Editing

Most paid work is editing: another background, a longer edge, one stain less. Two habits save trouble. Compare the part that should be unchanged **dot by dot** with the original. And keep the original.

## Judging pictures

| Question | Method |
|---|---|
| Does it show what was asked? | A model that compares picture and words, or one that answers questions about the picture |
| Is it well made? | People choosing between two pictures, without knowing which is which |
| Are they varied? | Distance between the pictures of one prompt |
| Is it a copy? | Nearest neighbour in the training data or in known works |

A famous number is **FID**. It compares the statistics of thousands of generated and real pictures. It tells you something about a model, and nothing about one picture.

## Say that it is artificial

People should know when a picture was generated. European rules ask that such pictures are marked in a form machines can read. Three layers help together: visible words, signed origin data in the file (**C2PA**), and a watermark hidden in the dots. Each one alone can be removed.

```note contexttrace Building the diffusion loop and PNG provenance
**Image maker** implements this full pipeline in readable Python. `noise.py` (`schedule` and `add_noise`) constructs the forward corruption schedule, `denoiser.py` (`guess`) predicts the clean signal underneath noisy pixels, and `latent.py` (`shrink` and `unfold`) compresses images so denoising runs in a compact space before decoding back. `sampler.py` (`step` and `make`) iterates from pure seed noise to a crisp output as step count trades speed for sharpness, and `pngfile.py` (`to_png` and `read_notes`) writes origin notes directly into PNG `tEXt` chunks.
```

## In a product

- **Make it a job.** Pictures take seconds. Give back a number at once and show progress.
- **Check both ends.** The words before, the picture after. Real people, children, brands and documents need rules of their own.
- **Save the recipe**: words, seed, steps, guidance, model version.
- **Store the file elsewhere** and keep only its address in the database.
- **Ask about rights**: what was the model trained on, who owns the result, does the provider stand behind you in a dispute?
- **Set limits per user.** A loop that makes pictures is an expensive loop.

```note pitfall Synchronous image routes and missing recipes break production
Calling a 10-second image model directly inside a synchronous web request ties up app workers until load balancers throw `504` timeouts under a modest burst — while client retries silently pay for duplicate renders. Worse, skipping post-generation safety filters or failing to store the prompt, seed, and model snapshot leaves you unable to audit or reproduce a brand-violating image when a customer complains. Always queue renders asynchronously, cap per-user spend, and moderate outputs before publishing URLs.
```

```quiz
Q: A customer wants last month's picture again, with a blue car instead of a red one. What do you need?
- Only the words > Without the seed, you get a different scene.
+ The saved recipe and the original picture, then an edit of the car only > The rest stays as it was, and you can check that dot by dot.
- A larger model > Size does not bring back a lost seed.
> Save the recipe with each picture. Afterwards it is too late.

Q: Pictures look harsh, with burnt colours, and all alike. What do you try first?
- More steps > It is not unfinished, it is overdone.
+ Lower the guidance > Too strong a pull towards the words has exactly this look.
- A new seed > The next one will look just as harsh.
> Change one setting at a time, with the seed fixed.
```
