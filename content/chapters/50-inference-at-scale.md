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
- **Writing the answer (decode)** generates one token at a time, streaming *every* model weight across the memory bus just to perform a tiny calculation for that single token. It is limited by **memory bandwidth**.

Hardware engineers visualise this crossover with a **roofline** chart: as arithmetic intensity (calculations per byte fetched) rises, throughput climbs steeply until it hits the flat ceiling of the chip's raw compute. Knowing which side of that bend your workload sits on tells you immediately whether a faster chip, higher memory bandwidth, or a larger batch will actually move the needle. The program does this for an imaginary card and four situations. In which of them is the memory the limit, and in which the calculating?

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

That single simulation explains the economics of serving at a glance: for one lonely user, the GPU hauls eight gigabytes of weights across memory just to produce a single token. With 32 concurrent users, it hauls those *exact same* eight gigabytes once and produces 32 tokens in nearly the same time, until the batch grows large enough to hit the compute ceiling instead. (In a real server, each active conversation's KV cache must also be streamed from memory on every step, which pulls the crossover point earlier on long contexts.)

In the output, 32 people get 32 times as many tokens as one person, and the limit is still the memory. With 256 people the calculating becomes the limit. And reading a prompt is limited by calculating even for a single person.

## Mixture of experts

If fetching the weights is the limit, there is an obvious idea: fetch fewer of them.

Dense transformers activate every single weight on every single token, which makes very large models slow and expensive to run. A **mixture of experts (MoE)** architecture breaks that link: inside each layer sit dozens of smaller feed-forward sub-networks ("experts"), and a tiny learned router sends each token to only a few of them. When you read a spec like `"400B total, 17B active"`, translate it straight into hardware requirements: you need **GPU memory to hold 400B parameters**, and you pay **compute and bandwidth closer to 17B per token**.

- **The upside**: near-frontier model quality at the latency and cost of a dramatically smaller model.
- **The catch**: every expert still has to stay resident in GPU memory, and when many tokens pile into the same popular experts, load imbalance creates hidden bottlenecks.

That is why MoE models shine in high-traffic data-centre clusters (where large batches keep all experts busy across multiple GPUs) and disappoint on a single developer workstation that simply lacks the RAM to load the whole parameter footprint.

## When it does not fit on one GPU

Such a model calculates little, but it still needs room for everything.

Sooner or later, a model's weights plus the KV cache for real user concurrency exceed a single GPU's memory. Once that happens, you have four main ways to spread the work, each trading hardware simplicity for a different communication cost:

| Way | What is split | Price |
|---|---|---|
| Copies (data parallel) | Nothing. Each GPU has the whole model | Memory. Simple, so do it first |
| Tensor parallel | Every layer, across GPUs | They talk in every layer. Keep them in one machine |
| Pipeline parallel | Layers 1 to 40 here, 41 to 80 there | Waiting. Works between machines |
| Expert parallel | The experts of an MoE | Uneven load |

Follow a disciplined order before reaching for multi-node complexity: shrink the model first with [[quantization]], use tensor parallelism across GPUs inside one fast NVLink server next, and cross the network between multiple machines only when a single host physically cannot fit the workload.

## Reading here, writing there

The model is divided. You can also divide the *work*, along the two phases from the beginning.

Because prefill is compute-hungry and decode is latency-sensitive, running both on the exact same GPU creates an awkward collision: whenever one user submits a huge document, prefill monopolises the chip and everyone else's streaming response freezes mid-sentence.

Most teams start with **chunked prefill**, which slices long prompts into small chunks and interleaves them between decode steps so active streams stay smooth without changing cluster topology. At high traffic, large serving fleets go a step further with **disaggregated serving**: one dedicated pool of GPUs handles prefill exclusively, another handles decode exclusively, and the finished [[kv-cache]] transfers across fast interconnects between them. Always try chunked prefill first; disaggregation only pays off once traffic is large enough to justify tuning two separate pools.

## Cold starts

So far the number of machines was fixed. During the day it should follow the number of users, and that is harder than it sounds.

GPUs are expensive, so shutting idle replicas down looks appealing on a finance spreadsheet. The catch is that waking a large model server back up is nothing like booting a Node.js API: you have to acquire a GPU node, pull a multi-gigabyte container image, stream tens or hundreds of gigabytes of weights into VRAM, and warm up CUDA graphs before the first token ever moves. That multi-minute pause is the [[cold-start]]. The program adds up the parts for a model of 140 GB, in three situations. What takes the longest in each?

```python run Where do the minutes go?
def wake(model_gb, disk_gb_s, machine=60, image=40, warm=20):
    return {"machine": machine, "program": image, "weights": model_gb / disk_gb_s, "warm up": warm}
for name, args in (("weights from the internet", (140, 0.3)), ("weights on a local disk", (140, 5)), ("machine kept ready", (140, 5, 0, 0))):
    parts = wake(*args); total = sum(parts.values())
    print(f"{name:26} {total / 60:5.1f} min   longest: {max(parts, key=parts.get)}")
```

The remedies are straightforward once you see where the minutes actually go: pre-stage weights on fast local NVMe storage instead of downloading them over the network, keep your container image lean, and keep at least one warm replica alive during active hours. **Scale to zero** works nicely for internal tools, nightly batch pipelines, and staging environments, not for an interactive chat where a user abandons the page after ten seconds.

From the internet it takes 9.8 minutes, mostly for the weights. With a local disk it is 2.5 minutes, and now the machine itself is the slowest part. With a machine that is already waiting, 0.8 minutes.

## Adding and removing machines

Since starting takes minutes, you must decide early that you need another machine. What tells you?

Autoscaling LLM servers catches traditional web teams off guard because standard infrastructure metrics lie. CPU usage stays low while the GPU works hard, and raw GPU utilisation sits near 98% whether a replica is comfortably serving 5 concurrent users or drowning under 50.

Scale on the signals users actually experience: waiting queue depth, time to first token, and how close KV-cache memory is to saturation. Because provisioning a new GPU replica takes minutes rather than seconds, trigger scale-out early while you still have headroom. Scale back down slowly, and always drain active connections cleanly so an in-flight stream finishes its last sentence instead of dropping mid-word.

## Sending requests to the right copy

Now several copies are running. Which one gets the next request?

An ordinary round-robin load balancer treats every backend replica as interchangeable. For language models, that blind symmetry throws away huge performance wins because different replicas hold different warm state in GPU memory:

- **Cache-aware routing**: steer follow-up turns of a conversation (or requests sharing a large document prefix) back to the replica whose KV cache already holds that prefix, slashing TTFT and prefill compute.
- **Adapter-aware routing**: when a hundred customers share one base model with their own lightweight [[lora]] adapters, route each tenant's traffic to a replica that already has that adapter loaded in memory.
- **Balance locality against load**: never route purely by cache hit. If every user in your product starts with the same huge system prompt, naive cache affinity will pile 100% of traffic onto a single melting GPU while its peers sit idle.

```note pitfall Pure prefix affinity melts one replica while peers sit idle
Routing purely by prompt-prefix hash when 90% of requests share the same 8,000-token system instructions funnels almost all traffic onto one unlucky GPU. That replica hits 100% KV-cache saturation, triggers preemption storms, and drives p99 TTFT past 15 seconds while seven sibling GPUs sit at 5% load. Always combine prefix-cache affinity with live queue-depth and KV-load awareness (such as power-of-two-choices routing) so hot prefixes spill over automatically.
```

## The names

You know the tasks now. For each of them there is software, and its names are easily confused.

Inference infrastructure has its own dense ecosystem of projects and file formats. Knowing which layer each name belongs to makes serving docs and postmortems much easier to follow:

| Name | Job |
|---|---|
| vLLM, SGLang | Serve a model to many people |
| TensorRT-LLM | The same, tuned for NVIDIA |
| NVIDIA Dynamo, llm-d, Ray Serve | Direct many such servers |
| ONNX Runtime | Run smaller models on many kinds of hardware |
| safetensors | The usual weight file. Unlike older formats, it cannot run code when opened |
| GGUF | The usual file for laptops |

```note production Simple replica fleets vs multi-node LLM orchestrators
Up to a handful of GPUs serving one model, plain `vLLM` or `SGLang` replicas behind Envoy or NGINX with queue-depth autoscaling (`KEDA`) stay clean and easy to troubleshoot. Once you run dozens of GPUs needing prefix-aware routing, disaggregated prefill/decode pools, or multi-LoRA placement, specialised orchestrators (`llm-d`, `NVIDIA Dynamo`, `Ray Serve LLM`, `SGLang Router`) save months of brittle custom glue, trading simplicity for a heavier Kubernetes operational footprint.
```

You do not need to learn them all. Remember the three layers: a file holds the weights, a server runs them, and a director distributes the requests among many servers. When a new name turns up, ask first which layer it belongs to. The remark about safetensors is a matter of security: only open weight files in this format if they come from strangers.

## Before you build any of this

Most product teams will never need to operate disaggregated GPU fleets, write custom prefix routers, or babysit vLLM autoscalers, and you should be glad of that. Rent managed inference APIs first, and only take on self-hosting when your monthly token bill, strict data-residency regulations, or a custom fine-tuned model genuinely forces the move.

Even if you stay on hosted APIs for years, reading through this machinery once pays lasting dividends. Every quirk you see from an API (a sluggish first token after a quiet hour, steep discounts on cached input prefixes, or cheaper asynchronous batch endpoints) makes complete physical sense once you know what is happening on the silicon behind it.

```note contexttrace Capacity sizing and multi-provider failover in code
Even before operating a multi-node cluster, two Almanac projects let you test the core serving mechanics directly. In **Inference server**, `gpumemory.py` (`weights_gb`, `cache_gb`) and `cacheblocks.py` (`Blocks`) budget and page concurrent KV caches, `quantize.py` (`squeeze_groups`) trades weight precision for memory headroom, `batching.py` (`run_batch`) packs continuous slots, and `cli.py` (`load`, `capacity`) measures sustainable goodput. Above individual servers, **LLM gateway**'s `circuit.py` (`Breaker`) and `failover.py` (`make_caller`) shed overloaded backends and route around outages automatically.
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
