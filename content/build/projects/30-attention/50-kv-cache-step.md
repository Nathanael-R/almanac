---
title: The KV cache: never calculate anything twice
stage: The parts that do the work
file: kvcache.py
gives: The trick that makes chat affordable
prod: If you run a model server you'll watch two numbers. **Time to first token** is how long it takes to read the prompt, and **time per output token** is how fast it writes after that. Prompt caching keeps these keys and values around so the next request can skip the reading.
deep: inference#The KV cache | inference#Two phases | transformers#Work through the numbers
---
A model writes one word at a time. For word 501 it needs the keys and values of the 500 words before it. For word 502 it needs those of 501 words, of which 500 are the same as before. If it calculates them again each time, the work adds up quickly:

```python
def without_cache(n):
    return sum(range(1, n + 1))

for n in [10, 100, 1000]:
    print(f"{n} words: {without_cache(n):,} calculations instead of {n:,}")
```

```output
10 words: 55 calculations instead of 10
100 words: 5,050 calculations instead of 100
1000 words: 500,500 calculations instead of 1,000
```

## Remember them

An earlier word never changes, because of the mask: it cannot see what comes later. So its key and value stay the same as well. Calculate them **once** and keep them. That is the [[kv-cache]]:

```python
keys = []
for word in ["the", "cat", "slept"]:
    keys.append(f"key of {word}")
    print("looks at", len(keys), "keys, calculated 1")
```

```output
looks at 1 keys, calculated 1
looks at 2 keys, calculated 1
looks at 3 keys, calculated 1
```

With this, output becomes fast enough for a conversation.

## What it costs

Speed is paid for with memory. For every token, each layer keeps a key and a value for each head, and every number takes up 2 bytes. You multiply all of it:

2 (key and value) × layers × heads × numbers per head × tokens × bytes

For a small conversation that is nothing. For many long ones it is more than the model itself.

```predict
Q: A model fits on the graphics card with room to spare. With one user everything works, and with ten long conversations the memory runs out. Why?
- The model is loaded ten times >> All users share the same weights.
+ Every conversation needs its own cache, and it grows with each token >> The weights stay the same size. The caches do not.
- The computer gets too hot >> That makes it slower, but does not use memory.
```

```build
=== task
`CachedAttention` calls `self.project` for all words again at every step. `project(vector)` returns three things, the query, key and value, and it is the expensive part.

1. In `__init__`, create two empty lists, `self.keys` and `self.values`.
2. In `step`, project only the **new** vector, add its key and value to the lists, and call `attend` with the new query and everything stored.
3. In `cache_bytes`, return the product from above.
=== starter
from attend import attend

class CachedAttention:
    def __init__(self, project):
        self.project, self.seen = project, []

    def step(self, vector: list[float]) -> list[float]:
        self.seen.append(vector)
        parts = [self.project(v) for v in self.seen]
        return attend(parts[-1][0], [k for _, k, _ in parts], [v for _, _, v in parts])

def cache_bytes(layers: int, kv_heads: int, head_size: int, tokens: int, bytes_each: int = 2) -> int:
    return 0
=== lines
parts = [self.project(v) for v in self.seen] :: Correct, and 500 times too much work. Keep two lists, `keys` and `values`, and append to them.
return 0 :: Two lists (keys **and** values), for each layer, head, number and token. This memory grows with every token of every user. It decides how many people one GPU can serve.
=== check
Same answer as before :: _same()
One projection per token :: _calls() == 20 :: Store the results instead of the vectors.
Memory of an 8B model at 8,000 tokens :: cache_bytes(32, 8, 128, 8000) == 1_048_576_000 :: 2 × layers × heads × size × tokens × bytes.
=== helpers
def _p(v): return [x + 1 for x in v], [x * 2 for x in v], [x - 1 for x in v]
def _same():
    vs = [[0.1 * i, 0.2, 0.3 * i] for i in range(6)]
    c = CachedAttention(_p); got = [c.step(v) for v in vs][-1]
    ps = [_p(v) for v in vs]; want = attend(ps[-1][0], [p[1] for p in ps], [p[2] for p in ps])
    return all(abs(a - b) < 1e-9 for a, b in zip(got, want))
def _calls():
    n = [0]
    def p(v): n[0] += 1; return _p(v)
    c = CachedAttention(p)
    for i in range(20): c.step([i, 1])
    return n[0]
=== hint
`q, k, v = self.project(vector)`, append `k` and `v`, `return attend(q, self.keys, self.values)`.
=== solution
from attend import attend

class CachedAttention:
    def __init__(self, project):
        self.project, self.keys, self.values = project, [], []

    def step(self, vector: list[float]) -> list[float]:
        q, k, v = self.project(vector)
        self.keys.append(k)
        self.values.append(v)
        return attend(q, self.keys, self.values)

def cache_bytes(layers: int, kv_heads: int, head_size: int, tokens: int, bytes_each: int = 2) -> int:
    return 2 * layers * kv_heads * head_size * tokens * bytes_each
```

## What you have now

The same results with a fraction of the work, and an explanation for several things you may have wondered about: why the first word takes longest, why long conversations fill a graphics card, and why providers charge less when many requests begin with the same text.

All parts are ready. What is missing are the numbers that a model **learns**. The next lesson adds them.

```play How many people fit on one GPU?
look :: Long conversations fill the card long before the model does.
pick tokens = 8000:A chat, 32000:A long report, 128000:A whole book :: Each person sends
select precision = 16 bit, 8 bit :: Cache precision
===
from kvcache import cache_bytes
import view
each = cache_bytes(32, 8, 128, tokens, 2 if precision == "16 bit" else 1) / 1e9
free = 24 - 16
view.figures([("One conversation", f"{each:.2f} GB"), ("Free on a 24 GB card after an 8B model", f"{free} GB"), ("Conversations at once", int(free / each) if each else 0, "bad" if free / (each or 1) < 1 else "good")])
```

```work Ravi, platform
"We're out of memory, but the model is only 16 GB and the card has 24. What's eating it?"
- "A memory leak. Restart it." >> It comes back, because it is not a leak.
+ "The [[kv-cache]]. It grows with every token of every open conversation." >> Eight thousand tokens take about 1 GB on this model, so eight long chats fill the card. Limit length, limit how many run at once, or shrink the cache.
- "The tokenizer." >> That uses a few megabytes.
```
