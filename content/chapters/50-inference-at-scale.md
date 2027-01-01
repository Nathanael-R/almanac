---
title: Inference at scale
part: Serving models
minutes: 13
summary: What limits a GPU, mixture of experts, splitting a model over machines, cold starts and routing. The vocabulary of a serving team.
book: 9:405-447
terms: inference compute-bound memory bandwidth-bound parallelism batching throughput latency
---
When you [hosted your own model](#/c/self-hosting), there was one machine and one model. Large services have hundreds of machines, and models that do not fit on any single one. You will probably never run such a thing. But you use it every day, and its vocabulary turns up in job interviews and price lists. This chapter makes that vocabulary understandable.

After this chapter you can:

- say whether a job is limited by computing power or by memory speed
- explain "400B total, 17B active", and what this means for the machine
- name the ways to divide a model among several cards
- explain why new machines arrive late, and why a request should go to the right one

You need [inference](#/c/inference) and [self-hosting](#/c/self-hosting). This chapter continues from both.

## Two speed limits

Strip away the marketing specs and a GPU really only does two things: it multiplies matrices (compute), and it hauls numbers from its high-bandwidth memory into its cores (memory bandwidth). Whichever of those two finishes slower sets the speed limit for the entire step:

- **Reading the prompt (prefill)** processes thousands of tokens in parallel against the same model weights, giving the chip huge amounts of arithmetic per fetched byte. It is limited by **compute**.
- **Writing (decode)** makes one token at a time. For each one, **all** the numbers of the model have to be fetched from memory, and then only a little is calculated with them. So the brake is **fetching**, which depends on the **memory bandwidth**.

There is a drawing for this that looks like a roof, and so it is called **roofline**. On the left, it goes up: here, the chip is waiting for the memory. On the right, it is flat: here, the chip is calculating as fast as it can. If you know where you are, you know what would help: faster memory, a faster chip, or more users at once.

The program does this for an imaginary card and four situations. In which of them is the memory the brake, and in which is it the calculating?

```python run Which limit do you hit?
flops, bandwidth = 1.0e15, 3.0e12           # a round, imaginary GPU: calculations and bytes per second
weights_gb, params = 8, 8e9                 # 8 billion parameters at 8 bits
def tokens_per_second(batch, tokens_each_pass):
    work = 2 * params * batch * tokens_each_pass / flops
    fetch = weights_gb * 1e9 / bandwidth
    return batch * tokens_each_pass / max(work, fetch), "compute" if work > fetch else "memory"
for name, batch, each in (("write, 1 person", 1, 1), ("write, 32 people", 32, 1), ("write, 256 people", 256, 1), ("read a 4,000-token prompt", 1, 4000)):
    speed, limit = tokens_per_second(batch, each)
    print(f"{name:27} {speed:>9,.0f} tokens/s   limited by {limit}")
```

Now you can see why one single user is so expensive. For each token, eight gigabytes are fetched from memory. With 32 users, they are fetched **once**, and 32 tokens come out, in nearly the same time. This works until the card can't calculate any faster.

(In real life, each user's notes have to be fetched as well. So with long conversations, this point comes sooner.)

In the output, 32 people get 32 times as many tokens as one person, and the limit is still the memory. With 256 people the calculating becomes the limit. And reading a prompt is limited by calculating even for a single person.

## Mixture of experts

If fetching the weights is the limit, there is an obvious idea: fetch fewer of them.

In an ordinary model, all the numbers are used for each token. If it is very large, that is slow and expensive. In a **mixture of experts (MoE)**, each layer has many small networks, called experts. A switch sends each token to only a few of them.

If you read `"400B total, 17B active"`, it means two things. You need **memory for 400 billion** numbers. But it is about **as quick as a model with 17 billion**.

- **The good part**: it is nearly as clever as a very large model, and as quick and cheap as a much smaller one.
- **The catch**: all the experts have to be in memory, even those with nothing to do. And if many tokens want to go to the same one, there is a queue.

So such models are great for large providers. There, so many people ask that all the experts are busy. On your own computer, they are often a disappointment, because they don't fit in.

## When it does not fit on one GPU

Such a model calculates little, but it still needs room for everything.

At some point, the model and the notes for all the users no longer fit on one card. Then you have to share the work out. There are four ways to do that, and in each, the cards have to talk to each other in a different way:

| Way | What is split | Price |
|---|---|---|
| Copies (data parallel) | Nothing. Each GPU has the whole model | Memory. Simple, so do it first |
| Tensor parallel | Every layer, across GPUs | They talk in every layer. Keep them in one machine |
| Pipeline parallel | Layers 1 to 40 here, 41 to 80 there | Waiting. Works between machines |
| Expert parallel | The experts of an MoE | Uneven load |

Do the simple things first. Make the model smaller with [[quantization]]. If that isn't enough, use several cards in **one** computer. Only if that isn't enough either do you need several computers, because the way between them is much slower.

## Reading here, writing there

The model is divided. You can also divide the *work*, along the two phases from the beginning.

Reading and writing get in each other's way. If somebody sends a very long document, the card is busy reading it. And everybody else, who is in the middle of an answer, has to wait.

The simple solution is called **chunked prefill**. The document is read in small bites, and in between, the others get their turn.

Large providers go further, with **disaggregated serving**. Some cards only read, and others only write. The notes ([[kv-cache]]) are sent from one to the other. Try the simple way first. The other one is only worth it with very many users.

## Cold starts

So far the number of machines was fixed. During the day it should follow the number of users, and that is harder than it sounds.

Graphics cards are expensive. So why not switch them off when nobody needs them? Because it takes so long to start them again. You need a free computer. The program has to be loaded, and then the model, which can be more than a hundred gigabytes. That can take minutes, and is called a [[cold-start]].

The program works it out for a model of 140 GB, in three situations. What takes the longest in each?

```python run Where do the minutes go?
def wake(model_gb, disk_gb_s, machine=60, image=40, warm=20):
    return {"machine": machine, "program": image, "weights": model_gb / disk_gb_s, "warm up": warm}
for name, args in (("weights from the internet", (140, 0.3)), ("weights on a local disk", (140, 5)), ("machine kept ready", (140, 5, 0, 0))):
    parts = wake(*args); total = sum(parts.values())
    print(f"{name:26} {total / 60:5.1f} min   longest: {max(parts, key=parts.get)}")
```

Once you know what takes so long, you know what helps. Keep the model on a fast disk in the same computer. Keep the program small. And leave at least one server running while people are working. Switching everything off (**scale to zero**) is fine for jobs at night. It isn't for a chat, because nobody waits for minutes there.

From the internet it takes 9.8 minutes, mostly for the weights. With a local disk it is 2.5 minutes, and now the machine itself is the slowest part. With a machine that is already waiting, 0.8 minutes.

## Adding and removing machines

Since starting takes minutes, you must decide early that you need another machine. What tells you?

With ordinary servers, you look at how busy they are, and start another one if needed. With models, that is misleading. The processor has hardly anything to do. And the graphics card always shows about 98%, whether it is serving 5 people well or 50 badly.

So look at what people notice. How long is the queue? How long until the first word? How full is the memory? Because a new server takes minutes to start, begin early. When you switch one off, take your time, and let it finish its last answers first.

## Sending requests to the right copy

Now several copies are running. Which one gets the next request?

Usually, it doesn't matter which server a request goes to. With language models, it does, because each one has different things in its memory:

- **Send people back to where they were.** If a server still has the notes for a conversation, it doesn't have to read it all again. Then the first word comes much sooner.
- **Think of the extra layers.** If a hundred customers share one model, and each has a small layer of their own ([[lora]]), send each to a server that has already loaded theirs.
- **But don't overdo it.** If all requests begin in the same way, they would all go to the same server. It would be overloaded, while the others have nothing to do.

```note pitfall One works, seven watch
It is clever to send similar requests to the same card, because it still knows the beginning. But if nearly all of them begin in the same way, they all go to the same one. People wait there for 15 seconds, while seven other cards have nothing to do.

So also look at how long the queue is. If it is too long, send people to another card.
```

## The names

You know the tasks now. For each of them there is software, and its names are easily confused.

There are a lot of names in this field. If you know what each one is for, you will find your way around much more easily:

| Name | Job |
|---|---|
| vLLM, SGLang | Serve a model to many people |
| TensorRT-LLM | The same, tuned for NVIDIA |
| NVIDIA Dynamo, llm-d, Ray Serve | Direct many such servers |
| ONNX Runtime | Run smaller models on many kinds of hardware |
| safetensors | The usual weight file. Unlike older formats, it cannot run code when opened |
| GGUF | The usual file for laptops |

```note production Simple for as long as possible
With a few cards and one model, this is enough: the same server several times, and something in front of it that shares out the requests. You can understand that, and you can repair it.

If you have dozens of cards, there are special programs that do this better. But they are complicated, and somebody has to know them well.
```

You do not need to learn them all. Remember the three layers: a file holds the weights, a server runs them, and a director distributes the requests among many servers. When a new name turns up, ask first which layer it belongs to. The remark about safetensors is a matter of security: only open weight files in this format if they come from strangers.

## Before you build any of this

Most teams will never need any of this, and can be glad of that. Use a provider first. Only run your own servers if the bill really gets too high, if the law demands it, or if you have a model of your own.

It is still good to have read about it. Now you know why the first word sometimes takes so long, and why repeated beginnings are cheaper. And you know why you get a discount if you can wait.

```note contexttrace Where you will build this
In **Inference server**, you work out how many people a card can serve (`gpumemory.py`). You share out the memory in small pieces (`cacheblocks.py`), and fill free places at once (`batching.py`). In **LLM gateway**, you send people somewhere else if a server is down (`circuit.py`, `failover.py`).
```

## What to remember

- Reading is limited by computing power, writing by memory speed. Many users at once make better use of the memory.
- A mixture of experts calculates with a small part of its weights, but needs room for all of them.
- First compress, then divide within one machine, and only then among several.
- Starting a machine takes minutes. So watch the queue, and react early.
- Send a request to the copy that already knows its beginning, but not when this copy is overloaded.

To see these mechanisms in small, build [the inference server](#/b/inference-server). [The next chapter](#/c/architecture) returns to your own product, and puts all its parts into one picture.

```quiz
Q: You double a GPU's computing power and keep its memory speed. One person chats with the model. What changes?
- Answers are written twice as fast > Writing for one person is limited by fetching weights from memory.
+ Hardly anything while writing, but long prompts are read faster > Reading is limited by compute, writing by memory bandwidth.
- Twice as many people fit > How many fit depends on the amount of memory.
> Know which limit you are at before you buy.

Q: Which signal should add another model server?
- Processor load of the machine > The processor is nearly idle while the GPU works.
- GPU use of 98% > It looks like that with few users too.
+ Requests wait longer than your target > It measures what people feel, and it rises before everything breaks.
> Scale on waiting, and early, because a new server needs minutes.
```
