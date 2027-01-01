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

When a model answers, it looks like one smooth process. But inside, there are two completely different parts. First it reads, and then it writes. And each is slow for a different reason:

```flow
Prefill | read the whole prompt at once, limited by compute -> Decode | write one token at a time, limited by memory speed
```

If you know that, you can understand the five numbers that you will find at every provider:

- **Time to first token (TTFT)**: time spent waiting in the queue plus the entire prefill pass. It grows with prompt length and is what users experience as that awkward pause before text begins to appear.
- **Time per output token (TPOT)**: the steady pace of decode once generation starts, governing whether streaming text feels brisk or sluggish.
- **Total latency**: TTFT plus TPOT multiplied by the number of generated tokens. For non-streaming background jobs, this is the only clock that matters.
- **Throughput**: combined tokens per second across *every* concurrent user on the server. This determines how many GPUs you need, and therefore your bill.
- **Goodput**: how many requests a second are answered **quickly enough**. It doesn't help if the server does a lot, and everybody has to wait too long for it.

Explore how prompt length, output length, and concurrency push those numbers around in the lab below:

```lab latency
```

## The KV cache

The second phase would be hopelessly slow without one trick, and this trick is what fills the memory.

To write word number 501, the model has to look back at the 500 before it. If it worked everything out again each time, that would take for ever. So it makes notes on each word, and uses them again and again. These notes are in the memory of the graphics card, and are called the **KV cache**.

That makes it fast, but it needs memory. The model itself always takes up the same amount. The notes get longer with each word, and each user has their own. So on a busy server, the memory is usually full long before the card is working flat out. Work out how quickly that happens:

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

In the past, requests were done in fixed groups. This is called **static batching**. If one person wanted 20 words and another 200, the first one's place stayed empty until the second one was finished.

Today, servers use **continuous batching**. As soon as somebody is finished, the next one takes their place. In the program, there are eight requests of different lengths, and four places. How many steps does each way need?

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

It is the same work: 380 steps one way, and 200 the other, only because no place stays empty. The more people you serve at once, the more the server gets done, and each one hardly gets slower. That works until the memory or the computing power runs out. Finding this point is the most important setting on such a server.

```note pitfall When everybody waits for the slowest
If you answer people in fixed groups, all of them wait until the longest answer is finished. The expensive card has little to do in the meantime. Newer servers let somebody new in as soon as a place is free.

But there has to be enough memory. If not, the server throws somebody out in the middle, and starts again from the beginning later. That makes everything slow, and there is no error message. So leave some memory free.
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

In real life, it is a little slower than that. But this simple sum with two numbers is always roughly right. And it explains three things:

- If you make a model smaller, from 16 to 4 bits, it also gets **faster**, because there is less to fetch.
- A very large model is slow on a laptop, even if it fits in.
- **Several users at once cost hardly any more.** The numbers have been fetched anyway, and can be used for thirty people.

Reading is a different matter. There, thousands of tokens are worked on at the same time. So it isn't the fetching that takes time, but the **calculating**. So one request has two different brakes, one after the other. And that is why a trick that speeds up one of them seldom helps with the other.

## Latency against throughput

That was the speed for a single user. With many, two kinds of speed pull in different directions.

If more and more people come, the same thing always happens. At first, the server gets more and more done, and nobody notices anything. At some point, it is full. Then queues form, and it gets slow for everybody.

The best place is just before that. You find it with the **goodput**, because it drops as soon as people have to wait too long.

So two people can say completely different things about the same server, and both are right. `"It writes 4,000 tokens a second!"` is for everybody together. `"It writes 15 tokens a second"` is what one person sees. So always ask which one is meant.

```note contexttrace Where you will build this
In **Attention**, you see how a model keeps notes, and how much memory they need (`kvcache.py`). In **Inference server**, you go on with that. You work out how many people fit on one card (`gpumemory.py`), make the model smaller (`quantize.py`), and fill each free place at once (`batching.py`). In the end, you find out how many visitors it can take (`cli.py`).
```

## Long prompts hurt the neighbours

Sharing a machine has another side effect, and you may have noticed it yourself.

Reading takes a lot of computing power. If somebody sends a text with 60,000 tokens, the card is busy with it for several seconds. All the others, who are in the middle of an answer, suddenly stand still.

There are two ways to prevent that. The long text can be read in small bites, with everybody else getting a turn in between. This is called **chunked prefill**. Very large providers use separate cards for reading and for writing. That is called **disaggregated serving**.

So if answers stop for two seconds every now and then, first look if somebody is sending very long texts.

## The other tricks

You have now met the main ideas. In the documentation of any server you will find some more names.

These are the basics. Modern servers have more tricks, and each helps with a different problem:

| Technique | Idea | Helps |
|---|---|---|
| Quantization | Fewer bits per weight | Memory, speed |
| Prefix caching | Reuse prefill for shared beginnings | TTFT, cost |
| Speculative decoding | A small model guesses several tokens, the large one checks them together | TPOT |
| Paged attention | Store the cache in blocks, so none is wasted | More users per GPU |
| Splitting prefill and decode | Separate machines for each phase | Steady latency |
| Parallelism across GPUs | Split layers or matrices | Models too large for one GPU |

One of them looks like magic, and is called **speculative decoding**. A small, fast model guesses the next few words. The large one checks them all at once. What is right stays, and what is wrong is thrown out. So the result is **exactly as good** as without the trick, only faster. It works best with texts that are easy to guess, such as code.

```note production Rent or run it yourself?
If you use a provider, they look after the machines and all the tricks that make them fast. If you have few requests, or sometimes many and sometimes none, that is nearly always cheaper.

Running it yourself is worth it if your cards are busy for more than about half of the day and night. Or if the data must not leave the house.
```

## Speculative decoding, in numbers

How much does this guessing bring? It depends on how often the small model is right.

Does that always help? It depends on how well the small model guesses. After a wrong guess, everything that comes after it has to be thrown away too:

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

You don't need a server of your own to use this knowledge. It also explains what makes a provider fast or slow:

- Keep the beginning of your prompt short and always the same. Then the first word comes sooner, and it is cheaper.
- Ask for short answers. Each word takes time.
- Ask for several things at the same time if they don't depend on each other.

It also explains why an API feels snappier on Sunday morning than at 10 a.m. Tuesday: providers continuously adjust batch sizes, caching, and routing under live load.

## Reading a provider's speed page

Providers like to show their best numbers: short prompts, at a quiet time, and on average. So ask about your own case. How long is it until the first word, **with a prompt as long as yours**? How fast does it write? How long do the slowest 5% take? And what is it like in your region, when everybody is at work?

It is best to measure it yourself. Write a small program that sends a real request every ten minutes for a week, and writes down the times. That tells you more than any ranking.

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
