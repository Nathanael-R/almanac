---
title: Do not read everything again
stage: The parts that do the work
file: kvcache.py
gives: The trick that makes chat affordable
prod: Every LLM serving dashboard reports two numbers rooted right here: **time to first token** (reading the prompt in "prefill") and **time per output token** (generating with the cache in "decode"). Prompt caching works by keeping these stored keys and values alive between requests.
deep: inference#The KV cache | inference#Two phases | transformers#Work through the numbers
---
Every time a language model generates a new word (say token 501) attention has to compare that new token's query against the keys and values of all 500 tokens that came before it. If you recomputed those 500 keys and values from scratch on every single step, generating a one-page reply would mean repeating the same matrix multiplications hundreds of thousands of times.

Because earlier tokens never change once they have been processed, serving engines compute each token's key and value once and keep them in GPU memory: the [[kv-cache]]. That single trade (memory for speed) is what makes live streaming chat affordable, and it is also why long conversations quickly fill a graphics card and limit how many users one GPU can serve at once.

```build
=== task
`step` receives only the newest vector. Store its key and value, then attend over everything stored so far. `project` turns a vector into `(query, key, value)` and is the expensive part: call it once per new token.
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
