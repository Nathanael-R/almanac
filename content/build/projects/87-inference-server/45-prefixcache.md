---
title: Reuse the shared prompt prefix across users
stage: The parts that do the work
file: prefixcache.py
gives: Block-level prefix KV caching that shows how one dynamic token busts cache hit rate
prod: Automatic Prefix Caching in vLLM, RadixAttention in SGLang, and provider prompt caching (Anthropic/OpenAI) all hash fixed-size token blocks chained from token 0. Keeping stable system prompts and tool definitions at the front yields 70%–90% prefill savings; inserting a per-request timestamp or user ID on line 1 silently drops cache hits to 0%.
deep: inference#The other tricks | cost-and-latency#Caching answers | inference#Two phases
---
In almost every real AI product, requests share a massive common beginning: a 2,000-token system prompt, twenty tool schemas, or a shared company handbook. Recomputing the [[kv-cache]] prefill for those identical tokens on every single request wastes GPU compute and drags down time to first token.

Modern serving engines solve this with **prefix caching**: they split each prompt into fixed-size token blocks (`block_size`) and key each block by the chained hash of every block before it (`parent_hash + current_block`). That chaining rule is why prompt layout matters so much in production. As long as two requests match from block 0 onward, every shared block is a free cache hit, whereas changing a single token in block 0 (like `"Current time: 10:42:07"`) alters every downstream hash and wipes out the entire cache.

```predict
Q: Your agent sends a 4,000-token system prompt + tool menu on every request. Someone adds `Current time: 10:42:07` on line 1. What happens to your prefix cache hit rate?
- It drops slightly because only the first line changes >> Prefix cache blocks are chained from token 0, so a change in block 0 invalidates every block after it.
+ It collapses to 0% because every downstream block depends on the earlier tokens' attention state >> Attention is causal: later KV vectors depend on earlier tokens, so dynamic fields must always go at the end of the prompt.
- Nothing, because the cache matches substrings anywhere in the prompt >> Prefix caching only reuses an exact matching prefix from position 0.
```

```build
=== task
Write `prefix_hits(prompts: list[list[str]], block_size: int = 4) -> dict` returning `{"cached_tokens": int, "prefilled_tokens": int, "hit_rate": float}`. Process prompts in order. Only full blocks of length `block_size` can be cached; a trailing partial block is always prefilled. Each full block's cache key is the tuple of all tokens from index `0` up to the end of that block. If a block key is already in the cache, add `block_size` to `cached_tokens`; otherwise add `block_size` to `prefilled_tokens` and insert the key. Round `hit_rate` (`cached_tokens / total_tokens`, or `0.0` if empty) to 4 decimals.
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

```work Tariq, inference engineer
"Our Anthropic bill doubled overnight after we moved the user's name and current date to the top of the system prompt."
- "The new model version must have raised prices." >> Check your cache-read token ratio first. Moving two dynamic fields to the top explains a 2x–5x bill jump all by itself.
+ "Putting per-request text at the front busted our prefix cache on every turn. Move stable instructions and tools first, dynamic fields last." >> Ordering prompts from most-static to most-dynamic is one of the highest-ROI optimizations in AI engineering.
- "Turn off prompt caching so the bill is predictable." >> Disabling caching locks in the higher bill permanently instead of fixing the prompt ordering.
```
