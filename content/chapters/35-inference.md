---
title: Inside inference
part: Serving models
minutes: 13
summary: Prefill, decode, KV cache and batching: why the first word is slow and the rest are not.
book: 9:405-447
terms: inference latency throughput TTFT TPOT KV cache batching speculative decoding
---
You ask a model something. For a second, nothing happens. Then the words pour out. Why this order, and not the other way round? Why does a long document make the first word late, but not the second? And why is the same model slower on Tuesday morning than on Sunday? It is all explained by what happens inside the machine, and with this knowledge you can make your own product faster.

After this chapter you can:

- explain the two phases of every answer, and what limits each
- estimate how fast a model can write on a given machine, with one division
- say why servers handle many people at once, and what this does to each of them
- read a provider's speed figures critically

You need [the chapter on transformers](#/c/transformers), above all keys and values.

## Two phases

When an LLM answers a prompt, it feels like one smooth stream of work. Inside the GPU, however, every request splits into two completely different phases with opposite hardware bottlenecks:

```flow
Prefill | read the whole prompt at once, limited by compute -> Decode | write one token at a time, limited by memory speed
```

Understanding that split immediately explains the five performance metrics you will see on every inference dashboard and provider status page:

- **Time to first token (TTFT)**: time spent waiting in the queue plus the entire prefill pass. It grows with prompt length and is what users experience as that awkward pause before text begins to appear.
- **Time per output token (TPOT)**: the steady pace of decode once generation starts, governing whether streaming text feels brisk or sluggish.
- **Total latency**: TTFT plus TPOT multiplied by the number of generated tokens. For non-streaming background jobs, this is the only clock that matters.
- **Throughput**: combined tokens per second across *every* concurrent user on the server. This determines how many GPUs you need, and therefore your bill.
- **Goodput**: requests per second that *also* meet your TTFT and TPOT targets. Raw throughput sets your cost; goodput sets whether users actually enjoy the product.

Explore how prompt length, output length, and concurrency push those numbers around in the lab below:

```lab latency
```

## The KV cache

The second phase would be hopelessly slow without one trick, and this trick is what fills the memory.

During decode, generating token 501 requires attending to the key and value vectors of all 500 tokens that came before it. Recomputing those vectors from scratch on every single step would make long replies unbearably slow. Instead, the inference engine caches every layer's keys and values in GPU memory as each token is processed and reuses them on every subsequent step.

That trade rescues speed, and shifts the bottleneck straight to GPU RAM. Unlike the model's weights (which take a fixed slice of memory regardless of traffic), the KV cache grows linearly with context length *and* with the number of active requests. On a busy server, you almost always run out of KV cache memory long before you run out of raw GPU compute. Calculate how quickly it adds up:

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

The cache makes one answer quick. A server has to give many answers at the same time.

Serving a single user on a server-grade GPU is wildly wasteful: the chip spends almost all of its time hauling model weights out of memory to produce just one token, leaving its math units nearly idle. Batching lets the GPU load those weights once and compute the next token for dozens of users in the same pass.

Older **static batching** grouped requests together and forced the entire batch to wait until the longest reply finished, so a 20-token answer sat burning a slot beside a 200-token essay. Modern servers use **continuous batching**: the moment any request emits its stop token, it leaves the batch and a waiting request steps straight into its slot on the very next decode step. The program has eight requests of different lengths and four slots. How many steps does each way need?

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

The same work takes 380 steps in one case and 200 in the other, only because no slot stands idle. Raising batch size increases total throughput dramatically while nudging each individual user's token speed down only slightly, right up until memory or compute saturates. Balancing that trade-off is the central tuning knob on every inference engine.

```note pitfall Static batching and KV preemption storms
Serving with static batching forces fast 30-token answers to sit idle beside 2,000-token generations, leaving expensive GPUs 60–70% underutilised. Even with continuous batching, under-sizing KV cache headroom under bursty long-context traffic triggers silent preemption storms: the engine evicts active requests mid-decode and recomputes their prefill from scratch, multiplying TTFT 5x and causing cascading client timeouts long before an OOM ever hits your logs.
```

## Predict speed from two numbers

You know the two phases now. This is enough to estimate the speed of a machine that you have never seen.

You do not need a complicated simulator to estimate how fast a model can possibly stream to one user. During decode, generating a single token requires reading *every* model weight from GPU memory once. Divide the chip's memory bandwidth by the model's byte size, and you get a clean upper bound. How fast could a laptop run a model with 70 billion weights at 4 bits? Try the division in your head first: 70 × 4 ÷ 8 is 35 GB, and the laptop reads 100 GB per second.

```python run A speed estimate on a napkin
def decode_ceiling(params_b, bits, bandwidth_gb):          # tokens a second for a single user
    return bandwidth_gb / (params_b * bits / 8)
machines = {"laptop, 100 GB/s": 100, "gaming GPU, 1,000 GB/s": 1000, "server GPU, 3,300 GB/s": 3300}
for name, bw in machines.items():
    print(f"{name:24s}", "   ".join(f"{p}B at {b} bit: {decode_ceiling(p, b, bw):6.1f} t/s" for p, b in ((8, 16), (8, 4), (70, 4))))
```

Real-world throughput lands below that ideal ceiling once KV-cache reads and kernel overhead enter the picture, yet that two-number napkin estimate gets the order of magnitude right every time. It immediately explains three facts that otherwise seem unrelated: why quantizing weights from 16-bit to 4-bit makes decoding *faster* rather than merely smaller, why a laptop stalls on a 70B model even when it fits in unified RAM, and why **batching is nearly free** at small batch sizes: once the GPU has hauled those weights across memory bandwidth, applying them to thirty users takes almost no extra time.

Prefill lives in a different regime altogether. Because thousands of prompt tokens are processed simultaneously as dense matrix multiplications, prefill saturates the GPU's **compute** units rather than its memory bus. One user request hits two completely different hardware walls back to back, which is why an optimisation that speeds up one phase rarely rescues the other.

## Latency against throughput

That was the speed for a single user. With many, two kinds of speed pull in different directions.

If you plot server throughput against per-user decode speed as concurrency climbs, you always see the same bend. At low concurrency, adding more simultaneous users raises total tokens per second steeply while each individual user barely notices any slowdown. Eventually you hit the knee of the curve: queues form, KV cache fills up, throughput flattens out, and individual user speed collapses. The sweet spot sits right before that bend, and **goodput** (requests per second meeting your latency target) finds it automatically, because it drops the moment either queuing or sluggish streaming breaks your promise to users.

This is why two engineers can quote completely different numbers for the exact same cluster and both be telling the truth: `"It pushes 4,000 tokens a second!"` (aggregate throughput across everyone) versus `"It writes at 15 tokens a second"` (what one person actually sees on screen). Whenever someone quotes a tokens-per-second figure, always ask which one they mean.

```note contexttrace Sizing KV memory and continuous batching slots
In **Attention**, `kvcache.py` (`CachedAttention` and `cache_bytes`) shows how caching prior keys and values avoids recomputing every token while growing memory linearly with context length. **Inference server** carries that arithmetic straight into serving: `gpumemory.py` (`weights_gb`, `cache_gb`, `people_at_once`) budgets VRAM between weights and concurrent sessions, `quantize.py` (`squeeze_groups`) compresses weights into 4-bit groups, `batching.py` (`run_batch`) frees slots the instant a short reply finishes, and `cli.py` (`load` and `capacity`) finds peak traffic before tail latency breaks.
```

## Long prompts hurt the neighbours

Sharing a machine has another side effect, and you may have noticed it yourself.

Because prefill is compute-heavy, a single 60,000-token document arriving on a shared GPU can monopolise the chip for several seconds. While that giant prompt runs through prefill, every other user mid-sentence experiences a sudden freeze in their token stream.

Modern engines fight this noisy-neighbour problem in two ways. **Chunked prefill** slices huge prompts into small pieces and interleaves them with active decode steps so nobody stalls for long. At very large scale, **disaggregated serving** goes further and puts prefill and decode on separate pools of GPUs altogether. If your streaming UI shows periodic two-second freezes across unrelated users, check your prompt-length distribution before blaming the network or load balancer.

## The other tricks

You have now met the main ideas. In the documentation of any server you will find some more names.

Continuous batching and KV caching are only the foundation. Modern serving stacks layer half a dozen complementary optimisations on top, each attacking a specific bottleneck:

| Technique | Idea | Helps |
|---|---|---|
| Quantization | Fewer bits per weight | Memory, speed |
| Prefix caching | Reuse prefill for shared beginnings | TTFT, cost |
| Speculative decoding | A small model guesses several tokens, the large one checks them together | TPOT |
| Paged attention | Store the cache in blocks, so none is wasted | More users per GPU |
| Splitting prefill and decode | Separate machines for each phase | Steady latency |
| Parallelism across GPUs | Split layers or matrices | Models too large for one GPU |

Speculative decoding is worth calling out because it looks like magic at first glance: a tiny draft model guesses the next several tokens, and the large target model verifies all of them in a single parallel forward pass. Because every guess is mathematically checked against the big model's probabilities, the final output distribution is **completely unchanged**. It shines on predictable text such as code, JSON, and structured edits, where the draft model guesses right most of the time.

```note production Hosted APIs vs self-hosted serving engines
Managed APIs (Anthropic, OpenAI, Google, Fireworks, Together) give you prefix caching, speculative decoding, and disaggregated prefill transparently with zero GPU on-call, almost always cheaper for bursty or moderate traffic. Self-hosting `vLLM`, `SGLang` (strong on shared-prefix RadixAttention), or `TensorRT-LLM` pays off once steady 24/7 utilisation exceeds ~50%, or when strict data residency and custom fine-tuned weights rule out shared APIs.
```

## Speculative decoding, in numbers

How much does this guessing bring? It depends on how often the small model is right.

Speculative decoding sounds like a free lunch until you look at the acceptance math. Guessing further ahead pays off handsomely when the small model predicts well, yet every rejected guess wastes draft compute and throws away the remaining guesses in that step:

```python run How much does guessing help?
def speedup(accept, guesses, draft_cost=0.08):
    """accept: chance that each guess is right. One big step checks all guesses together."""
    tokens = sum(accept ** i for i in range(guesses + 1))      # accepted run, plus one from the big model
    return tokens / (1 + guesses * draft_cost)
print("guesses   accept 50%   accept 80%   accept 95%")
for g in (1, 3, 5, 10):
    print(f"{g:4d}      " + "        ".join(f"{speedup(a, g):.2f}x" for a in (0.5, 0.8, 0.95)))
```

Look closely at the 50% column: guessing further ahead soon eats up its own gain. With 3 guesses the speedup is 1.51x, and with 10 only 1.11x. Acceptance rate depends heavily on what you are generating: high on boilerplate code, SQL, and constrained JSON, much lower on open-ended brainstorming or creative prose. On a heavily loaded server, the speedup shrinks as well, because speculative decoding relies on spare compute capacity that large active batches are already consuming.

## What this means if you only use an API

Even if you never touch a GPU or deploy vLLM yourself, these mechanics explain almost every latency surprise you encounter behind a hosted API. Trimming bloated system prompts and keeping a stable prefix so providers hit their prefix cache slashes TTFT and lowers your bill. Keeping answers concise reduces total wall-clock time linearly because every extra output token requires another full decode step. Firing independent tool calls or sub-prompts in parallel beats running them sequentially, because you pay the prefill and network latency once instead of five times.

It also explains why an API feels snappier on Sunday morning than at 10 a.m. Tuesday: providers continuously adjust batch sizes, caching, and routing under live load.

## Reading a provider's speed page

Vendor benchmark tables are almost always measured under flattering conditions: short prompts, quiet hours, and arithmetic means that smooth over ugly spikes. When evaluating a model provider for production, look specifically for time to first token *at your real prompt length*, per-request tokens per second, the **95th percentile** rather than the average, and numbers from your actual deployment region during peak business hours.

Better yet, do not trust any marketing chart on faith. Run a tiny cron script for a full week that fires one realistic request every ten minutes and logs TTFT, TPOT, and errors. That single week-long chart will teach you more about real-world reliability and tail latency than every public leaderboard combined.

## What to remember

- An answer has two phases. Reading is limited by computing power, writing by the speed of the memory.
- Long prompts delay the first word. Long answers take the most time overall.
- The KV cache makes writing fast, and is what fills the memory when many people are there.
- Memory speed ÷ size of the model = the highest possible speed for one user.
- If somebody names a speed, ask: for one person, or for all together?

If you only use an API, you now know enough. If you want to run a model yourself, [the next chapter](#/c/self-hosting) calculates whether it fits and whether it pays. To write these mechanisms yourself, build [the inference server](#/b/inference-server).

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
