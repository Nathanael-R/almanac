---
title: Inference at scale
part: Serving models
minutes: 15
summary: What limits a GPU, mixture of experts, splitting a model over machines, cold starts and routing. The vocabulary of a serving team.
book: 9:405-447
terms: inference compute-bound memory bandwidth-bound parallelism batching throughput latency
---
## Two speed limits

A GPU does two things: it calculates, and it fetches numbers from its memory. Whichever is slower sets the pace.

- **Reading the prompt** (prefill) calculates a lot with the same weights. It is limited by **compute**.
- **Writing the answer** (decode) fetches all weights for each token and calculates little. It is limited by **memory bandwidth**.

Engineers draw this as a **roofline**: speed rises with the number of calculations per fetched byte, until the roof of the chip is reached. The point where it bends tells you what a faster chip would bring you.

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

One line explains batching: with one person, the GPU fetches eight gigabytes to make a single token. With 32 people, it fetches the same eight gigabytes and makes 32. The cache of each conversation must be fetched too, which this little model leaves out.

## Mixture of experts

In a **mixture of experts** (MoE), each layer has many small networks, and a router picks a few for each token. "400B total, 17B active" means: you need **memory for 400** and **calculate with 17**.

- Good: the quality of a large model at the speed of a smaller one.
- Bad: all of it must be in memory, and busy experts can become a bottleneck.

So an MoE pays off with much traffic and disappoints on a single desk.

## When it does not fit on one GPU

| Way | What is split | Price |
|---|---|---|
| Copies (data parallel) | Nothing. Each GPU has the whole model | Memory. Simple, so do it first |
| Tensor parallel | Every layer, across GPUs | They talk in every layer. Keep them in one machine |
| Pipeline parallel | Layers 1 to 40 here, 41 to 80 there | Waiting. Works between machines |
| Expert parallel | The experts of an MoE | Uneven load |

Usual order: smaller numbers ([[quantization]]) first, then tensor parallel within one machine, and several machines last.

## Reading here, writing there

A long prompt occupies the GPU, and everybody else's answer stutters. Large installations therefore separate the two: some machines only read, others only write, and the [[kv-cache]] travels between them. This is **disaggregated** serving. The gentler version is **chunked prefill**: read the long prompt in portions between the writing steps. Try that first.

## The names

| Name | Job |
|---|---|
| vLLM, SGLang | Serve a model to many people |
| TensorRT-LLM | The same, tuned for NVIDIA |
| NVIDIA Dynamo, llm-d, Ray Serve | Direct many such servers |
| ONNX Runtime | Run smaller models on many kinds of hardware |
| safetensors | The usual weight file. Unlike older formats, it cannot run code when opened |
| GGUF | The usual file for laptops |

## Cold starts

A server that is switched off costs nothing and answers nobody. Waking it takes minutes: get a machine, load the program, load the weights, warm up. This is the [[cold-start]].

```python run Where do the minutes go?
def wake(model_gb, disk_gb_s, machine=60, image=40, warm=20):
    return {"machine": machine, "program": image, "weights": model_gb / disk_gb_s, "warm up": warm}
for name, args in (("weights from the internet", (140, 0.3)), ("weights on a local disk", (140, 5)), ("machine kept ready", (140, 5, 0, 0))):
    parts = wake(*args); total = sum(parts.values())
    print(f"{name:26} {total / 60:5.1f} min   longest: {max(parts, key=parts.get)}")
```

Cures: weights on a local disk, a small program image, one machine always running. **Scale to zero** suits internal tools and tests, not a chat that people wait for.

## Adding and removing machines

Scale on what people feel: length of the queue, waiting time for the first token, or how full the cache memory is. GPU use is a bad signal, since it shows nearly 100% with 5 people or 50. Add machines early, because they need minutes. Remove them slowly, and let running answers finish first.

## Sending requests to the right copy

A plain load balancer deals requests out in turn. For models, that wastes work:

- **Cache-aware routing**: send a conversation to the copy that already holds its beginning. The first token comes much sooner.
- **Adapter-aware routing**: a hundred customers with a small [[lora]] each share one base model. Send a request where its adapter is already loaded.
- **Load still counts.** If everybody shares one system prompt, pure cache routing sends everybody to one machine.

## Before you build any of this

Most teams never need this chapter's machinery. Rent first. Look at your own servers when the bill, a law or a special model forces you. But read it once: an API's odd behaviour, such as a slow first token after a pause, or cheaper cached input, makes sense when you know what happens behind it.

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
