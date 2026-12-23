---
title: Inside inference
part: Serving models
minutes: 22
summary: Prefill, decode, KV cache and batching: why the first word is slow and the rest are not.
book: 9:405-447
terms: inference latency throughput TTFT TPOT KV cache batching speculative decoding
---
## Two phases

```flow
Prefill | read the whole prompt at once, limited by compute -> Decode | write one token at a time, limited by memory speed
```

- **Time to first token (TTFT)**: queueing plus prefill. Grows with the prompt.
- **Time per output token (TPOT)**: the pace after that.
- **Total** is TTFT plus TPOT times the number of output tokens.
- **Throughput**: tokens per second over all users. This sets cost.
- **Goodput**: requests per second that also meet your latency target. This sets happiness.

```lab latency
```

## The KV cache

To write token 501, the model needs the keys and values of the 500 before it. It stores them instead of computing them again. Decoding becomes fast, and memory becomes the limit.

```exercise Size of the KV cache
Return bytes needed: 2 (key and value) × layers × heads × head_dim × bytes per value × tokens × requests.
=== starter
def kv_bytes(layers, kv_heads, head_dim, tokens, requests, bytes_per=2):
    return 0

print(kv_bytes(32, 8, 128, 8192, 1) / 1e9, "GB")
=== check
One token in an 8B-style model is 128 KB :: kv_bytes(32, 8, 128, 1, 1) == 131072
Grows with requests :: kv_bytes(32, 8, 128, 8192, 4) == 4 * kv_bytes(32, 8, 128, 8192, 1)
8-bit cache halves it :: kv_bytes(32, 8, 128, 100, 1, 1) * 2 == kv_bytes(32, 8, 128, 100, 1, 2)
=== hint
It is one long multiplication.
=== solution
def kv_bytes(layers, kv_heads, head_dim, tokens, requests, bytes_per=2):
    return 2 * layers * kv_heads * head_dim * bytes_per * tokens * requests

print(kv_bytes(32, 8, 128, 8192, 1) / 1e9, "GB")
```

## Batching

A GPU serving one user is mostly idle. **Continuous batching** lets requests join and leave at every token instead of waiting for a whole group to finish.

```python run Static and continuous batching
import heapq
lengths = [20, 200, 30, 25, 180, 15, 40, 35]      # tokens each request needs
slots = 4

static = sum(max(lengths[i:i + slots]) for i in range(0, len(lengths), slots))

ends = [0] * slots                                 # when each slot becomes free
for n in lengths:
    heapq.heappush(ends, heapq.heappop(ends) + n)
print("static batches:     ", static, "steps")
print("continuous batching:", max(ends), "steps")
```

Bigger batches raise throughput and slow each user a little. That trade is the main setting on any inference server.

## The other tricks

| Technique | Idea | Helps |
|---|---|---|
| Quantization | Fewer bits per weight | Memory, speed |
| Prefix caching | Reuse prefill for shared beginnings | TTFT, cost |
| Speculative decoding | A small model guesses several tokens, the large one checks them together | TPOT |
| Paged attention | Store the cache in blocks, so none is wasted | More users per GPU |
| Splitting prefill and decode | Separate machines for each phase | Steady latency |
| Parallelism across GPUs | Split layers or matrices | Models too large for one GPU |

Speculative decoding leaves the output distribution unchanged, because every guess is verified. It helps most on predictable text such as code.

## What this means if you only use an API

Shorter prompts and cached beginnings improve the first word. Shorter answers improve the total. Calls in parallel beat calls in sequence. Providers use every trick above, which is why speed varies with their load.

## Predict speed from two numbers

Decoding is limited by how fast weights can be read from memory. For every token, *all* weights are read once. So the ceiling for one user is roughly **memory bandwidth ÷ model size**.

```python run A speed estimate on a napkin
def decode_ceiling(params_b, bits, bandwidth_gb):          # tokens a second for a single user
    return bandwidth_gb / (params_b * bits / 8)
machines = {"laptop, 100 GB/s": 100, "gaming GPU, 1,000 GB/s": 1000, "server GPU, 3,300 GB/s": 3300}
for name, bw in machines.items():
    print(f"{name:24s}", "   ".join(f"{p}B at {b} bit: {decode_ceiling(p, b, bw):6.1f} t/s" for p, b in ((8, 16), (8, 4), (70, 4))))
```

Real numbers are lower, but the order of magnitude is right. It explains at once why quantization makes decoding *faster* and not just smaller, why a laptop cannot run a 70B model comfortably, and why **batching is nearly free**: once the weights have been read, they can serve thirty users as easily as one.

Prefill is different. It is limited by calculation, because thousands of tokens are processed at the same time. So there are two different bottlenecks in one request, and a trick for one rarely helps the other.

## Speculative decoding, in numbers

```python run How much does guessing help?
def speedup(accept, guesses, draft_cost=0.08):
    """accept: chance that each guess is right. One big step checks all guesses together."""
    tokens = sum(accept ** i for i in range(guesses + 1))      # accepted run, plus one from the big model
    return tokens / (1 + guesses * draft_cost)
print("guesses   accept 50%   accept 80%   accept 95%")
for g in (1, 3, 5, 10):
    print(f"{g:4d}      " + "        ".join(f"{speedup(a, g):.2f}x" for a in (0.5, 0.8, 0.95)))
```

With bad guesses, more guessing makes it *slower*. The acceptance rate depends on your text: high for code and structured output, low for poetry. On a busy server the gain also shrinks, since the spare computing power it uses is no longer spare.

## Latency against throughput

Plot them together. As you admit more requests at once, total tokens per second rises, first quickly and then slowly. Meanwhile each user's speed falls, first slowly and then quickly. The right place is just before the second curve bends. **Goodput**, requests per second that still meet the target, finds this point for you, because it falls when either goes wrong.

Two people can both be right about one server: "It does 4,000 tokens a second!" (all users together) and "It writes at 15 tokens a second" (one of them). Ask which one is meant, always.

## Long prompts hurt the neighbours

A 60,000-token prompt can occupy the GPU for seconds during prefill, and everybody else's text stops. **Chunked prefill** cuts it into slices with other people's tokens in between. **Splitting prefill and decode** puts them on different machines. If you see regular stutters in streams, look for long prompts arriving, not for a network fault.

## Reading a provider's speed page

Look for: time to first token *at your prompt length*, tokens per second per request, the 95th percentile and not the average, the region, the time of day. Then measure it yourself for a week with a small script that sends one typical request every ten minutes. You will learn more from this graph than from any comparison site.

```quiz
Q: Users complain that a long pause comes before a fast answer. What do you look at?
+ Prompt length, caching and queueing
- Output length
- The number of GPUs only
> That pause is TTFT, which comes from waiting in line and reading the prompt.

Q: Why does continuous batching beat static batching?
- It uses smaller models
+ Finished requests leave at once and new ones take their place
- It skips the KV cache
> In a static batch, short requests hold their slot until the longest one finishes.

Q: A model is quantized from 16 to 4 bits. Why does one user's text also appear faster?
- The model has fewer layers
+ Fewer bytes must be read from memory for each token
- The prompt gets shorter
> Decoding is limited by memory bandwidth. A quarter of the bytes can be read up to about four times as fast.

Q: Streams of all users pause for two seconds, a few times an hour. What is a likely cause?
+ Very long prompts being processed at once
- Too few users
- Speculative decoding
> Prefill of a huge prompt blocks decoding unless it is cut into chunks or moved elsewhere.
```
