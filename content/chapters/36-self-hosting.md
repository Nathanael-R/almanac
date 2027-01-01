---
title: Hosting your own model
part: Serving models
minutes: 12
summary: Memory arithmetic, quantization, inference servers and an honest cost comparison.
book: 9:419-447; 7:322-332
terms: quantization memory accelerators GPU serving numerical representations
---
Open models can be downloaded for nothing. So why pay a provider for every token? Sometimes there is indeed no good reason. But "free" weights need an expensive machine, and somebody who looks after it at night. Whether this is worth it can be calculated, and this chapter goes through the calculation.

After this chapter you can:

- calculate whether a model fits on a card, and how many people can use it at once
- choose how strongly to compress it, and test what was lost
- test a server so that the result holds in real life
- compare the cost with an API honestly

You need [the chapter on inference](#/c/inference): the KV cache and batching come up everywhere.

## Will it fit?

The first question is always the memory. For the weights, the calculation is short: billions of parameters × bits ÷ 8 gives the size in GB. A model with 8 billion parameters at 16 bits needs 16 GB. At 4 bits it needs 4 GB.

Then comes the part that many forget. Every conversation needs its own [KV cache](#/c/inference), and it grows with the length of the text. So the card must hold the weights *and* the caches of everybody who is there at the same moment. Try it:

```lab memory
```

Make the context longer, and watch which of the two parts grows.

## Quantization

If it does not fit, you can store each weight with fewer bits. This is called **quantization**. It is like rounding prices to whole dollars: the list gets shorter, and most sums still come out about right. In the lab, you can see what happens to the numbers:

```lab quantize
```

- **16 bits** is the normal starting point.
- **8 bits** usually loses very little.
- **4 bits** is often still good. You may notice a loss with hard reasoning, long texts and rare languages.
- **Below that**, be suspicious.

Do not rely on the average in a table. A model can lose 1% on average, and fail completely in one ability, perhaps exactly the one you need. So run your own evaluation on the compressed version.

## Choosing the format

When you look for a model, you will find it in several files with cryptic names. They say how it was compressed, and for which kind of machine:

| Format | Made for | Notes |
|---|---|---|
| BF16 / FP16 safetensors | GPU servers | The reference. Compare everything with this |
| FP8, INT8 | Newer GPUs | Small loss, good speed |
| AWQ, GPTQ (4 bit) | GPU servers | Uses example texts to decide what to protect. Use *your* texts |
| GGUF (Q4_K_M and others) | llama.cpp, Ollama, laptops | Mixed precision by layer |

For a server with a graphics card, you will probably take one of the first three. For your laptop, the last.

The remark about example texts in the third row is worth remembering. AWQ and GPTQ look at some texts to find out which weights are important. If those texts are English and your customers write in Yoruba, the wrong things are protected. Use texts of your own.

Then test what suffers first: long texts, numbers, your rarest language, [tool calls](#/c/tool-use) and strict formats. Ordinary chatting remains good for the longest time, and therefore tells you the least.

## Plan the memory, line by line

Now let us calculate a real case. You have a card with 24 GB and a model with 8 billion parameters. Thirty people should be able to use it at the same time. Is that possible?

The program subtracts the weights and some reserve from the memory, and divides the rest by the cache of one conversation. It tries three levels of compression and two lengths of context. Which of the six rows do you expect to reach 30?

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

None. The best comes close, with 29. And look at what decides: with 4 bits, the weights take only 4 GB. But if the context is 16,384 instead of 4,096 tokens, there is room for 7 people instead of 29. **The length of the context, not the weights, decides how many people fit.** This surprises nearly everyone.

It is the worst case, in which everybody fills their whole context. Real conversations are shorter, and modern servers reserve only what is needed. Still, begin with this table, and then measure.

## Servers

To run the model you need a program that does the batching, manages the cache and offers an address. You do not write that yourself. This is all it takes to start one:

```bash Start an OpenAI-compatible server
vllm serve your-org/model-8b-instruct \
  --max-model-len 8192 \
  --gpu-memory-utilization 0.90 \
  --enable-prefix-caching
```

Afterwards it can be used like the API of a provider. Two of the options you can now explain. `--max-model-len` limits the length of the context, and so prevents the worst case from the last section. `--enable-prefix-caching` keeps the beginnings that many requests share.

There are several such programs, for different purposes:

| Tool | Good for |
|---|---|
| vLLM, SGLang | Production throughput on GPUs |
| TensorRT-LLM | Highest speed on NVIDIA, more setup |
| llama.cpp, Ollama | Laptops, edge and development |

If you do not know which to take: Ollama on your laptop for trying things out, and vLLM on a server.

## A load test worth the name

The server answers your first question in a second. What does it do with a hundred people? You must find out before they arrive. A test that is worth something goes like this:

1. **Use real lengths.** Take 1,000 pairs of input and output lengths from your logs. If every test prompt has 500 tokens, the result is a fantasy.
2. **Send at a fixed rate.** If ten test clients each wait for their answer, they politely slow down when the server does. Real people do not. Send seven requests per second, whatever happens. This is called an **open load**.
3. **Increase it step by step**, five minutes each, and write down the waiting time, the speed and the length of the queue.
4. **Find the point where it tips over**, and look at what happens beyond it. Does it queue, refuse, or crash?
5. **Then run at 70% of it for an hour.** Some faults only show after a while.

Why only 70%? The program simulates a queue with a single counter. Customers arrive at random, and we look at the wait that only 5% exceed. If the wait at 70% is about nine times a normal request, what will it be at 95%?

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

43 times. The queue does not grow evenly, it explodes. When requests come at random, a counter that is almost always busy never catches up after a rush. A real server handles many requests at once, so its numbers are smaller, but the curve has the same shape. The last quarter of the machine is paid for with waiting.

## Running it

The test is passed, and real people are using it. Five habits keep it healthy:

- **Stay at about 70%** of the point where it tipped over.
- **Add machines when the queue grows**, or when the cache is nearly full. The load of the ordinary processor tells you nothing here.
- **Limit the queue.** "Please try again in a minute" is kinder than two minutes of silence.
- **Fix the versions** of model, server and driver. Test every update with your evaluation, because a new server version can change the answers.
- **Watch** the time to the first token, the writing speed, the queue, the cache and the errors.

If you remember only one thing from the memory calculation, let it be this:

```note pitfall It fits until people use it
A model that loads and answers one test request can still run out of memory with twenty users and long prompts. Size for the cache, not for the weights.
```

## Starting quickly

When the queue grows, you start another machine. How long until it helps? It has to boot, fetch a container of many GB, load tens of GB of weights, and warm up. This can take 5 to 15 minutes. By then the rush is over, or the customers are.

You can shorten it. Keep the weights on a fast local disk, make the container small, and above all keep one machine in reserve that is already running. Switching off *everything* when nobody is there saves money, but is only suitable for work that can wait.

```note production Raw GPU clusters vs serverless GPU platforms
Running your own Kubernetes GPU nodes (EKS or GKE with Karpenter) delivers the lowest hourly cost on reserved H100/L40S commitments, but CUDA mismatches, 10-minute cold starts, and regional GPU stockouts become your 3 a.m. pager. Many production teams start on serverless GPU platforms (`Modal`, `Baseten`, `RunPod`, or Fireworks dedicated deployments) that snapshot weights for 15–30 second scale-ups and handle multi-region failover until spend justifies a dedicated infra team.
```

## Several adapters, one model

In [the chapter on fine-tuning](#/c/fine-tuning) you saw that LoRA stores only a small correction. Here this pays off. A server can load the large model once, and hold many adapters beside it. Each request says which one it wants. So every customer can have their own version, without their own machine.

There are limits. Each adapter only fits the exact model it was trained on. Each needs some memory. And if many different ones are used in the same moment, it gets slower.

```note contexttrace Checking GPU budgets and adapter overhead before renting
Before signing a GPU contract, **Inference server** lets you model the limits in plain Python: `gpumemory.py` (`weights_gb` and `people_at_once`) turns a model card into an exact concurrency ceiling, `quantize.py` (`squeeze` and `restore`) measures the rounding error introduced by 4-bit compression, and `cli.py` (`capacity`) sweeps arrival rates until p95 wait breaches your latency target. Pairing that with **Fine-tuning**'s `lora.py` (`count_parameters` and `apply_adapter`) shows why dozens of tenant LoRA deltas add megabytes while one shared base model dominates VRAM.
```

## What does it cost?

Now you can answer the question from the beginning. A machine costs the same per hour, whether it works or not. So the price per token depends on how busy it is.

The program assumes a machine for $2 per hour that writes 2,500 tokens per second under full load, and an API that costs $0.60 per million. These numbers are examples, so put in your own. How busy must the machine be before it is cheaper?

```python run Self-host or API
gpu_hour = 2.00
tokens_per_second = 2500       # measured, whole server, under real load
api_price = 0.60               # per million tokens, blended
for busy in (0.05, 0.25, 0.60, 0.90):
    per_million = gpu_hour / (tokens_per_second * 3600 * busy) * 1e6
    print(f"busy {busy:4.0%}   ${per_million:5.2f} per million tokens   {'cheaper' if per_million < api_price else 'dearer'} than the API")
```

At 25% it is still dearer, and at 60% it is cheaper. The border is at about 37%. That sounds low. But think of a tool for an office: it is used eight hours a day, five days a week, and even then not evenly. This is less than 25% of the week.

So **how busy it is decides**, not the price of the machine. And the calculation still lacks the second machine in reserve and the hours of the people who look after it.

## The honest checklist before saying yes

Perhaps your numbers say yes. Before you do too, answer five questions, in writing:

- Who gets up at three in the morning when it stands still?
- What do we do if this type of card is not available in our region?
- Who tests new versions of the server?
- How do we get back to the old model if the new one is worse?
- What do we do on the day when an API is twice as good?

There can be excellent reasons in spite of everything: data that must not leave the house, a model you trained yourself, or a large and steady load. If you have good answers and one of these reasons, go ahead.

## What to remember

- Size of the weights in GB = billions of parameters × bits ÷ 8. Then add a cache for every conversation.
- The length of the context decides how many people fit.
- Compress as far as your own tests allow, and not further.
- Test with real lengths and at a fixed rate, and stay at 70% of the limit.
- Your own machine is only cheaper if it is busy much of the time.

Whether you use an API or your own machine, the bill comes at the end of the month. [The next chapter](#/c/cost-and-latency) makes it smaller, and the answers faster. To try all this in code, build [the inference server](#/b/inference-server).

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
