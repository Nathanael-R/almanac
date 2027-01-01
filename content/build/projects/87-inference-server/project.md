---
title: A model server
level: Expert
summary: What happens behind the address you send your prompts to? One expensive graphics card, hundreds of people, and a program that decides from step to step whose turn it is. You build this program, and afterwards you understand prices, waiting times and limits.
teaches: Planning memory, continuous batching, quantization, speculative decoding, prefix caching, load tests
milestones: The parts that do the work :: You know what fits and who is served when | The working program :: A complete scheduler shares the memory and shows its limit
run: python run.py
brief: tune-and-serve
---
```play Serve eight people
look :: Compare the empty places. An empty place is a card you pay for and do not use.
select mode = continuous, one group at a time :: How requests share the card
pick slots = 3:3, 1:1, 8:8 :: Places on the card
===
from batching import run_batch
import view
jobs = [("Ada", 0, 3), ("Bo", 0, 12), ("Chen", 0, 4), ("Dina", 1, 3), ("Eli", 2, 6), ("Fay", 3, 2), ("Gus", 4, 5), ("Hana", 5, 3)]
r = run_batch(jobs, slots, continuous=mode == "continuous")
view.lanes([(f"Place {s + 1}", a, b, n) for n, s, a, b in r], title="Steps of the model")
wait = [a - next(j[1] for j in jobs if j[0] == n) for n, s, a, b in r]
view.figures([("All finished after", f"{max(b for *_, b in r)} steps"), ("Average wait", f"{sum(wait) / len(wait):.1f} steps", "good" if sum(wait) / len(wait) < 4 else "bad")])
```

## What you will build

You send a prompt to a provider and get an answer. Sometimes it takes half a second for it to begin, sometimes five. Sometimes it says "overloaded". Why?

At the other end there is a graphics card that costs as much as a car. It should be used by as many people as possible at the same time, without its memory overflowing and without anybody waiting too long. You build the program that makes this possible. It divides the memory into small blocks, lets people in, produces one token for everybody at each step, and sends somebody back to the queue if it gets tight.

Instead of a real card, there is a simulation here that counts steps and blocks. The decisions are the same as in the big servers.

## Before you start

It helps if you know what a token is, and that a model writes one token after the other. You need lists, dictionaries and classes. The [[kv-cache]], which plays a leading role here, is explained in the first lesson.

## How the lessons connect

1. **Room** (lesson 1): how many people fit on one card?
2. **Speed** (lessons 2 to 5): four tricks. Serve many at once, use smaller numbers, guess ahead, and do not read the same thing twice.
3. **The server** (lessons 6 to 8): share the memory, a scheduler at the centre of it all, and a test under load.

## Why this matters at work

Even if you never run a model yourself, this explains your bill. Why is a request that may wait until the night cheaper? Why does a time at the beginning of the prompt cost so much money? After this project you can answer these questions.

If your team does run a model, put two curves side by side: how full the memory is, and how long the queue is. If both are high, you need more memory. If there is a queue although the memory is half empty, a setting is wrong, and a new card would not help.

## In production

The programs are called vLLM, SGLang or TensorRT-LLM. A card of your own only pays off if it is busy for at least half of the time, day and night. For irregular traffic, paying per token is cheaper.

What goes wrong most often:

- **The memory overflows.** Several people paste long documents at the same time, and everybody is thrown out.
- **Numbers that are too small.** The model was reduced to 4 bits, and nobody tested whether it still writes correct JSON.
- **A time at the top of the prompt.** Nothing can be reused any more, and everything takes twice as long.
