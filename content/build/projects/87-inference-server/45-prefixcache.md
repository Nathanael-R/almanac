---
title: Prefix caching: read the same beginning once
stage: The parts that do the work
file: prefixcache.py
gives: A cache for the beginning of prompts, and an eye for what destroys it
prod: vLLM, SGLang, Anthropic and OpenAI all cache prompts from the very first token. Keep the parts that never change, like instructions and tools, at the top, and you can skip 70% to 90% of the reading. Put a timestamp on line 1 and you lose all of it.
deep: inference#The other tricks | cost-and-latency#Caching answers | inference#Two phases
---
In a real product, nearly all requests have the same beginning: two pages of instructions, twenty descriptions of tools, perhaps a manual. Only the last few lines are different. The model reads all of it again each time, and you pay for it, and wait.

The result of reading is in the [[kv-cache]]. So keep it, and use it again for the next request with the same beginning. This is **prefix caching**, and it can save 70 to 90% of the reading.

## In blocks

The beginning is divided into blocks. A block can be used again if it is the same **and everything before it was the same too**. So its key consists of all tokens from the beginning up to its end:

```python
prompt = ["be", "kind", "and", "brief", "hello", "Ada"]
for end in range(2, len(prompt) + 1, 2):
    print(tuple(prompt[:end]))
```

```output
('be', 'kind')
('be', 'kind', 'and', 'brief')
('be', 'kind', 'and', 'brief', 'hello', 'Ada')
```

Why everything before it? Because a model reads each word in the light of those before. "He went to the bank" means something different after a story about a river. The intermediate results are different, although the words are the same.

```predict
Q: Your prompt has 4,000 tokens, always the same. Somebody writes `Current time: 10:42:07` on the first line. What happens?
- A small loss, since only one line changes >> What is in the key of the second block?
+ Nothing can be reused any more >> The time is in the key of **every** block. So whatever changes belongs at the end of the prompt, and whatever stays the same at the beginning.
- Nothing, the cache also finds matching parts in the middle >> It compares only from the beginning.
```

You can measure it:

```python
from prefixcache import prefix_hits

rules = [f"rule{i}" for i in range(16)]
time_first = [[f"time{n}"] + rules for n in range(5)]
time_last = [rules + [f"time{n}"] for n in range(5)]
print("time at the top:", prefix_hits(time_first)["hit_rate"])
print("time at the end:", prefix_hits(time_last)["hit_rate"])
```

```output
time at the top: 0.0
time at the end: 0.7529
```

The same words, only in a different order.

```build
=== task
`prefix_hits(prompts, block_size)` does not store anything. Go through the prompts in order:

1. For each **full** block, the key is the tuple of all tokens from the beginning up to the end of the block. If it is known, add `block_size` to `cached`, otherwise to `prefilled`, and remember the key.
2. What is left at the end and does not fill a block always counts as `prefilled`.
3. `hit_rate` is `cached` divided by all tokens, rounded to 4 places, or 0.0 if there are none.
=== starter
def prefix_hits(prompts: list[list[str]], block_size: int = 4) -> dict:
    cached = 0
    prefilled = sum(len(p) for p in prompts)
    total = cached + prefilled
    return {"cached_tokens": cached, "prefilled_tokens": prefilled, "hit_rate": round(cached / total, 4) if total else 0.0}
=== lines
prefilled = sum(len(p) for p in prompts) :: This skips caching altogether. Keep a `seen = set()` of prefix tuples `tuple(p[:end])` for each full block `end = block_size, 2 * block_size, ...`. A remainder smaller than `block_size` is always counted in `prefilled`.
=== check
Shared prefix gets cache hits :: prefix_hits([["sys", "a", "b", "c", "u1", "x"], ["sys", "a", "b", "c", "u2", "y"]], 4) == {"cached_tokens": 4, "prefilled_tokens": 8, "hit_rate": 0.3333}
Dynamic token at index 0 busts entire cache :: prefix_hits([["t1", "sys", "a", "b", "c", "d", "e", "f"], ["t2", "sys", "a", "b", "c", "d", "e", "f"]], 4) == {"cached_tokens": 0, "prefilled_tokens": 16, "hit_rate": 0.0}
Multi-block shared prefix reuses all shared blocks :: prefix_hits([["a", "b", "c", "d", "e", "f", "g", "h", "q1"], ["a", "b", "c", "d", "e", "f", "g", "h", "q2"]], 4)["cached_tokens"] == 8
Empty input safe :: prefix_hits([], 4) == {"cached_tokens": 0, "prefilled_tokens": 0, "hit_rate": 0.0}
=== helpers
=== hint
Keep `seen = set()`. For each prompt `p`, loop `for end in range(block_size, len(p) + 1, block_size): key = tuple(p[:end])`, incrementing `cached` if `key in seen` else adding to `seen` and incrementing `prefilled`. Finally add `len(p) % block_size` to `prefilled`.
=== solution
def prefix_hits(prompts: list[list[str]], block_size: int = 4) -> dict:
    seen, cached, prefilled = set(), 0, 0
    for p in prompts:
        for end in range(block_size, len(p) + 1, block_size):
            key = tuple(p[:end])
            if key in seen:
                cached += block_size
            else:
                seen.add(key)
                prefilled += block_size
        prefilled += len(p) % block_size
    total = cached + prefilled
    return {"cached_tokens": cached, "prefilled_tokens": prefilled, "hit_rate": round(cached / total, 4) if total else 0.0}
```

## What you have now

A cache that saves most of the reading, and an explanation for many mysteriously high bills. Order each prompt from "never changes" to "changes every time". This costs nothing and is one of the most profitable changes there is.

These are the tricks. In the second stage, you build the server in which they work together.

```work Tariq, inference engineer
"Our Anthropic bill doubled overnight after we moved the user's name and current date to the top of the system prompt."
- "The new model version must have raised prices." >> Check your cache-read token ratio first. Moving two dynamic fields to the top explains a 2x–5x bill jump all by itself.
+ "Putting per-request text at the front busted our prefix cache on every turn. Move stable instructions and tools first, dynamic fields last." >> Ordering prompts from most-static to most-dynamic is one of the highest-ROI optimizations in AI engineering.
- "Turn off prompt caching so the bill is predictable." >> Disabling caching locks in the higher bill permanently instead of fixing the prompt ordering.
```
