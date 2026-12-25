---
title: Hosting your own model
part: Serving models
minutes: 21
summary: Memory arithmetic, quantization, inference servers and an honest cost comparison.
book: 9:419-447; 7:322-332
terms: quantization memory accelerators GPU serving numerical representations
---
## Will it fit?

```lab memory
```

Weights in GB are roughly billions of parameters × bits ÷ 8. An 8B model takes 16 GB at 16 bits and 4 GB at 4 bits. Then add the KV cache for your longest contexts and most users at once.

## Quantization

```lab quantize
```

- **16-bit** (BF16) is the normal starting point.
- **8-bit** usually loses very little.
- **4-bit** (AWQ, GPTQ, GGUF variants) is often good, with visible loss on hard reasoning, long context and some languages.
- Below that, test with suspicion.

Always measure quantized versions on your own tasks. Average benchmark loss can hide one ability falling apart.

## Servers

```bash Start an OpenAI-compatible server
vllm serve your-org/model-8b-instruct \
  --max-model-len 8192 \
  --gpu-memory-utilization 0.90 \
  --enable-prefix-caching
```

| Tool | Good for |
|---|---|
| vLLM, SGLang | Production throughput on GPUs |
| TensorRT-LLM | Highest speed on NVIDIA, more setup |
| llama.cpp, Ollama | Laptops, edge and development |

`--max-model-len` matters more than people expect. It limits the context, and so the worst-case memory use.

## What does it cost?

```python run Self-host or API
gpu_hour = 2.00
tokens_per_second = 2500       # measured, whole server, under real load
api_price = 0.60               # per million tokens, blended
for busy in (0.05, 0.25, 0.60, 0.90):
    per_million = gpu_hour / (tokens_per_second * 3600 * busy) * 1e6
    print(f"busy {busy:4.0%}   ${per_million:5.2f} per million tokens   {'cheaper' if per_million < api_price else 'dearer'} than the API")
```

The numbers are placeholders. The pattern is not: **utilisation decides**. Add engineering time, a spare machine and on-call too.

## Running it

- **Load-test with real prompt lengths.** Raise the traffic until latency breaks your target, then operate at around 70% of that.
- **Scale on queue length or cache usage**, not CPU. A new GPU machine may need many minutes to load weights, so keep a spare.
- **Limit the queue.** Refusing quickly is better than a two-minute wait.
- **Pin versions** of model, server and driver, and test upgrades on your evaluation set.
- **Watch** TTFT, TPOT, queue depth, KV cache use, GPU memory and errors.

```note pitfall It fits until people use it
A model that loads and answers one test request can still run out of memory with twenty users and long prompts. Size for the cache, not for the weights.
```

## Plan the memory, line by line

```python run Can 30 people use an 8B model on one 24 GB card?
def plan(params_b, bits, layers, kv_heads, head_dim, ctx, users, card_gb, share=0.90, overhead=1.5):
    weights = params_b * bits / 8
    kv_per_user = 2 * layers * kv_heads * head_dim * 2 * ctx / 1e9
    free = card_gb * share - weights - overhead
    return weights, kv_per_user, int(free / kv_per_user)
for bits in (16, 8, 4):
    for ctx in (4096, 16384):
        w, kv, n = plan(8, bits, 32, 8, 128, ctx, 30, 24)
        print(f"{bits:2d} bit, {ctx:6,} tokens: weights {w:4.1f} GB, {kv:.2f} GB per full conversation, room for {n:3d}", "ok" if n >= 30 else "")
```

This is the worst case, in which everyone fills their whole context. Real conversations are shorter, and paging uses only what is needed. Even so, an architecture review wants exactly this table. The surprise for most people is that *context length*, not the weights, decides how many users fit.

## Choosing the format

| Format | Made for | Notes |
|---|---|---|
| BF16 / FP16 safetensors | GPU servers | The reference. Compare everything with this |
| FP8, INT8 | Newer GPUs | Small loss, good speed |
| AWQ, GPTQ (4 bit) | GPU servers | Uses example texts to decide what to protect. Use *your* texts |
| GGUF (Q4_K_M and others) | llama.cpp, Ollama, laptops | Mixed precision by layer |

Test quantized versions on: long contexts, numbers, your rarest language, tool calls and strict formats. Those suffer before general chat does.

## A load test worth the name

1. **Replay real lengths.** Take 1,000 pairs of input and output length from the logs. Constant 500-token prompts give a fantasy result.
2. **Send at a rate, not in a loop.** Ten clients that wait for each answer slow down politely when the server does. Real users do not. Use "7 requests per second, at random intervals" (an *open* load).
3. **Raise it in steps**, five minutes each, and record p50 and p95 for TTFT and TPOT, queue length and cache use.
4. **Find the knee**, and note what happens beyond it. Does it queue, refuse or crash?
5. **Run at 70% for an hour.** Slow memory leaks and fragmentation show up only here.

```python run Why you do not run at 95%
import random
random.seed(3)
def wait_p95(load, n=60000, service=1.0):
    t = free = 0.0; waits = []
    for _ in range(n):
        t += random.expovariate(load / service)
        start = max(t, free); waits.append(start - t)
        free = start + random.expovariate(1 / service)
    return sorted(waits)[int(n * .95)]
for load in (0.5, 0.7, 0.85, 0.95):
    print(f"{load:.0%} busy: 95th percentile wait is {wait_p95(load):5.1f}x a normal request")
```

Queues do not grow in a straight line. The last 25% of "efficiency" is paid for with minutes of waiting.

## Starting quickly

A new GPU machine has to boot, pull a container of many GB, load tens of GB of weights, and warm up. That can take 5 to 15 minutes. Shorten it: weights on a fast local disk or in the machine image, a small container, and one spare machine that is already running. Scaling to zero is only good for work that can wait.

```note production Raw GPU clusters vs serverless GPU platforms
Running your own Kubernetes GPU nodes (EKS or GKE with Karpenter) delivers the lowest hourly cost on reserved H100/L40S commitments, but CUDA mismatches, 10-minute cold starts, and regional GPU stockouts become your 3 a.m. pager. Many production teams start on serverless GPU platforms (`Modal`, `Baseten`, `RunPod`, or Fireworks dedicated deployments) that snapshot weights for 15–30 second scale-ups and handle multi-region failover until spend justifies a dedicated infra team.
```

## Several adapters, one model

Servers such as vLLM can hold one base model and many LoRA adapters, chosen per request. That suits a product with a tuned version per customer. Limits: every adapter must be made for exactly that base model, each uses some memory, and many different adapters in one batch slow it down.

```note contexttrace Checking GPU budgets and adapter overhead before renting
Before signing a GPU contract, **Inference server** lets you model the limits in plain Python: `gpumemory.py` (`weights_gb` and `people_at_once`) turns a model card into an exact concurrency ceiling, `quantize.py` (`squeeze` and `restore`) measures the rounding error introduced by 4-bit compression, and `cli.py` (`capacity`) sweeps arrival rates until p95 wait breaches your latency target. Pairing that with **Fine-tuning**'s `lora.py` (`count_parameters` and `apply_adapter`) shows why dozens of tenant LoRA deltas add megabytes while one shared base model dominates VRAM.
```

## The honest checklist before saying yes

Who is woken at 3 a.m.? What happens when the GPU type is unavailable in our region? Who tests new versions of the server? How do we roll back a model? What do we do on the day a hosted model is twice as good? If there are good answers and steady volume, go ahead.

```quiz
Q: A 14B model at 4 bits needs about how much memory for its weights?
- 14 GB
+ 7 GB
- 56 GB
> 14 billion × 4 ÷ 8 = 7 GB, before the KV cache and overhead.

Q: Your self-hosted GPU is busy 5% of the day. What is probably true?
+ An API would be cheaper
- You need a larger GPU
- You should quantize further
> You pay for idle hours. Self-hosting wins with steady, high use.

Q: You load-test with 10 clients in a loop, and the server looks perfect at any size of prompt. What is wrong with the test?
+ The clients wait for answers, so load falls when the server slows down
- Ten is too many
- It should use shorter prompts
> Closed-loop clients hide overload. Send requests at a fixed random rate, whatever the server does.

Q: 20 users with 16k contexts do not fit on your card, but with 4k they do. What limits you?
- The weights
+ The KV cache
- The tokenizer
> Weights are paid once. The cache grows with users times context length.
```
