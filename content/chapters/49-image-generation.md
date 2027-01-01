---
title: Making pictures
part: Working with models
minutes: 11
summary: How noise becomes a picture, what the settings do, and what a product around an image model needs.
book: 1:9-12; 2:49-56
terms: diffusion image generation multimodal foundation models modalities
---
You type "a lighthouse in the snow, seen from above", and four seconds later there is a picture that nobody ever painted. How does a machine get from words to a picture? The answer is unexpected: it has only ever learned to *clean*. With that one idea you can understand what the settings do, why hands go wrong, and what a product around such a model needs.

After this chapter you can:

- explain how a picture emerges from noise
- choose steps, seed, size and guidance on purpose, and estimate the cost
- pick a method when words are not enough
- plan a feature that makes pictures, including rights and labels

You need nothing from the chapters on text, except that a model learns by reducing its error. How models *read* pictures is in [images, documents, audio and video](#/c/multimodal).

## Noise in, picture out

Try to write down the rules for "a dog on a beach". Where do the ears go? You cannot do it, and nobody can. But everybody can *ruin* a photo of a dog on a beach. Add a little random noise, then a little more, until only grey snow is left.

That is the trick. Take millions of photos, ruin each one step by step, and train a network to go back one step: here is a noisy picture, what did it look like before? For this you need no rules, only photos.

Now start with pure noise, in which there is no picture at all, and let the network clean it, again and again. It always finds something to clean, and in the end there is a picture that never existed. This is called [[diffusion]].

```flow From words to a picture
Your words | turned into numbers -> Noise | from the seed -> Clean a little | 4 to 50 times -> Unfold | small to full size -> Picture | checked and labelled
```

There are relatives of this method. **Flow matching** learns a straighter way from noise to picture and needs fewer steps. Other models make a picture out of **tokens**, one after another, like text. These are often better at following long instructions, and at writing words into the picture.

## The network only cleans

Let us look at one step more closely. The network receives three things: the noisy picture, the information how noisy it is, and your words. It answers with a guess of the clean picture. Then a part of the noise is removed in that direction, and the next step begins.

In the first steps there is hardly anything to see, so only the large things can be decided: where is the horizon, is it light or dark? In the last steps the large things are fixed, and it is about fur, letters and reflections.

This explains the famous mistakes. Hands and small writing go wrong because they are details that are decided late and take up few dots. "Exactly seven candles" goes wrong because nothing in this process counts.

## Why it happens in a small space

A picture of 1024 × 1024 dots, with three colours each, has about three million numbers. To clean all of them thirty times would be far too slow.

So a second network, an **autoencoder**, first folds the picture into a much smaller form, called the **latent**. The cleaning takes place there, and only the result is unfolded to full size. It is like working on a sketch and having it enlarged at the end.

This makes the method affordable. It is also the second reason why small print suffers: when the picture is folded, the finest details are the first to go.

## Steps, seeds and speed

Now you can guess what the settings do:

- **Steps**: how often it cleans. More is better up to a point, and after that only slower.
- **[[seed]]**: the number from which the first noise is made. The same seed with the same settings and the same model gives the same picture, or nearly the same on other hardware.
- **Size**: twice the width and twice the height means four times the work, or more.
- **Distilled models** have learned to do in 1 to 8 steps what used to take 30.

The program below turns this into seconds. "Normal" uses guidance, which the next section explains. For now it is enough that it doubles the work. How many times longer will the poster take than the draft?

```python run What a picture costs in seconds
def seconds(side, steps, per_step_at_1024=0.12, guidance=True, fold=8):
    work = (side / 1024) ** 2
    return steps * per_step_at_1024 * work * (2 if guidance else 1)
for name, side, steps, g in (("draft", 512, 8, False), ("normal", 1024, 30, True), ("poster", 2048, 30, True), ("distilled", 1024, 4, False)):
    s = seconds(side, steps, guidance=g)
    print(f"{name:10} {side}px {steps:2} steps  {s:6.2f} s   {3600 / s:7,.0f} pictures per GPU hour")
```

The poster takes 28.8 seconds and the draft 0.24, which is 120 times as long. So let people choose among cheap drafts, and calculate the large version only for the one they pick. The time per step in this program is made up. Measure your own, and use the same calculation.

## Following your words

How do your words get into the picture? In each step the network is asked twice: once with your words, and once without them. The difference between the two answers is the direction in which your words pull. [[guidance]] says how far to go in this direction.

With a low value the picture looks natural and ignores half of what you asked. With a high value it obeys, and looks harsh and overdone. A **negative prompt** uses the same mechanism: instead of "without words", the second question contains what you do *not* want, and the picture moves away from it.

Some things cannot be said in words at all. Then give the model something to hold on to:

| You have | Method |
|---|---|
| A sketch, a pose, a depth map | A control network |
| A picture whose style you want | A reference picture |
| Twenty photos of your product | A small [[lora]] adapter |
| An existing picture to change | Editing, or inpainting with a mask |

```note production Order pictures, or make them yourself?
With a provider, you pay for each picture. You don't need a graphics card, and they also check for forbidden content. That is best for most people.

Running an open model such as Flux yourself is worth it if you need tens of thousands of pictures a day. Or if they have to show your own product very exactly.
```

## Editing

Most paid work with such models is not a new picture but a change to an old one: another background, a wider edge, one stain less. For this you give the model the picture and a **mask**, which marks the part that may change.

Two habits will save you trouble. First, compare the part that should have stayed the same with the original, **dot by dot**, in code. Models like to improve a face a little while they are at it. Second, always keep the original.

## Judging pictures

How do you know whether the new version of your feature is better? "It looks nicer" is not enough. Divide the question into four, because each has its own method:

| Question | Method |
|---|---|
| Does it show what was asked? | A model that compares picture and words, or one that answers questions about the picture |
| Is it well made? | People choosing between two pictures, without knowing which is which |
| Are they varied? | Distance between the pictures of one prompt |
| Is it a copy? | Nearest neighbour in the training data or in known works |

For the second row it matters that people compare two pictures without knowing which is the new one. Otherwise they see what they hope to see.

In papers you will find a number called **FID**. It compares the statistics of thousands of generated pictures with those of real ones. It says something about a *model*, and nothing about a single picture.

## Say that it is artificial

People should be able to find out that a picture was generated. In Europe, there are rules which require such pictures to be marked in a form that machines can read. There are three ways:

- **Visible words**, such as "made with AI" under the picture.
- **Signed information in the file** about where it comes from. The common standard is called **C2PA**.
- **A watermark** hidden in the dots, which you cannot see.

Each of them can be removed: words can be cropped, information is lost in a screenshot, and a watermark may not survive every change. So use them together.

```note contexttrace Where you will build this
In **Image maker**, you go the whole way. `noise.py` turns a picture into noise. `denoiser.py` guesses what is underneath. `sampler.py` starts with pure noise and makes a picture of it, step by step. `latent.py` makes the picture smaller first, so that it goes faster. And `pngfile.py` writes into the file where it came from.
```

## In a product

Everything so far was about one picture. If a thousand people use your feature, other things become important:

- **Make it a job.** A picture takes seconds. Give back a number at once, show the progress, and deliver the picture when it is ready.
- **Check both ends**: the words before, and the picture after. Real people, children, brands and documents need rules of their own.
- **Save the recipe**: words, seed, steps, guidance and model version. Without it you can never make this picture again.
- **Store the file elsewhere**, and keep only its address in the database.
- **Ask about the rights.** What was the model trained on, who owns the result, and does the provider stand by you in a dispute?
- **Set a limit for each user.** A loop that makes pictures is an expensive loop.

```note pitfall Don't let anybody wait for a picture
A picture takes 10 seconds or so. If the page waits for it, it stops with an error when many people come at once. People click again, and you pay twice. So do it in the background, and show when it is finished.

Also save the text, the start number (**seed**) and the version of the model. Otherwise, you can't make the same picture again or explain it. And check each picture before others see it.
```

## What to remember

- A diffusion model only learns to remove noise. Starting from pure noise, a new picture appears.
- Large things are decided first and details last. That is why hands and small print go wrong.
- Cost grows with the steps and the area. Make cheap drafts, and one large version.
- Guidance decides how strictly your words are followed. When words are not enough, use a sketch, a reference or a mask.
- In a product: a job queue, checks at both ends, a saved recipe, and a label that says it is artificial.

This ends the part about working with models directly. A model still knows nothing about your company. The next part changes that, and it begins with [embeddings](#/c/embeddings). To write the whole process of this chapter yourself, from noise to a labelled picture, build [the image maker](#/b/image-maker).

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
