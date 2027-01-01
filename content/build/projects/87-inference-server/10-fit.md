---
title: Will it fit? Weights and conversations
stage: The parts that do the work
file: gpumemory.py
gives: The size of card you need, before you rent it
prod: In vLLM these are `gpu_memory_utilization=0.9` and `max_model_len`. Halve `max_model_len` and about twice as many people fit on the same GPU. Most apps don't need a 128k window anyway.
deep: self-hosting#Will it fit? | self-hosting#Plan the memory, line by line | inference#The KV cache
---
Before you rent a card, take a pen. You can work out how many people it can serve. The memory of the card is needed for three things.

## 1. The model

A model consists of numbers, its **weights**. "8B" means 8 billion of them. A number with 16 bits takes 2 bytes, since 8 bits are one byte:

```python
for billions, bits in [(8, 16), (8, 4), (70, 16)]:
    print(f"{billions}B with {bits:2} bits: {billions * bits / 8:.0f} GB")
```

```output
8B with 16 bits: 16 GB
8B with  4 bits: 4 GB
70B with 16 bits: 140 GB
```

Remember this calculation. You will use it for years.

## 2. A reserve

About 10% stays free, because the program itself needs some as well.

## 3. The conversations

This one is often forgotten. While the model writes, it keeps intermediate results for each token of the conversation, so that it does not have to calculate them again. This is the [[kv-cache]]. It grows with every token, for every person separately:

```python
layers, heads, head_size, tokens = 32, 8, 128, 8000
numbers = 2 * layers * heads * head_size * tokens
print(f"{numbers:,} numbers, 2 bytes each: {numbers * 2 / 1e9:.2f} GB")
```

```output
524,288,000 numbers, 2 bytes each: 1.05 GB
```

The first 2 stands for two kinds, K and V. In each layer, each head stores `head_size` numbers of both, for each token. So one conversation of 8,000 tokens needs a whole gigabyte.

```predict
Q: A card has 24 GB. The model takes 16, and each conversation 1.05. How many people can use it at the same time?
- 22, that is 24 / 1.05 >> The model is on the card too.
- 7, that is (24 - 16) / 1.05 >> Nearly. The reserve is still missing.
+ 5, that is (21.6 - 16) / 1.05, rounded down >> A card for thousands of euros, and five people. That is why all the tricks in this project exist.
```

Always round **down**. If one conversation too many is let in, the memory overflows, and not only this one stops, but **all** of them.

```build
=== task
1. `weights_gb(billions, bits)` ignores the bits.
2. `people_at_once(card_gb, weights, cache_each)`: calculate `card_gb * 0.9 - weights`, and divide by the memory for each conversation. Round down with `int`. If the model does not fit, the result is 0, and never negative.
=== starter
def weights_gb(billions: float, bits: int = 16) -> float:
    return billions

def cache_gb(layers: int, kv_heads: int, head_size: int, tokens: int) -> float:
    return 2 * layers * kv_heads * head_size * tokens * 2 / 1e9

def people_at_once(card_gb: float, weights: float, cache_each: float) -> int:
    return round(card_gb / cache_each)
=== lines
return billions :: One parameter in 16 bits takes 2 bytes. So an 8B model needs 16 GB in 16 bits, and 4 GB in 4 bits. A rule you will use for years.
round(card_gb / cache_each) :: Forgets the weights and the reserve, and rounds **up**. One conversation too many ends in an out-of-memory error, which throws out *all* of them. `int()` rounds down.
=== check
Eight billion in 16 bits :: weights_gb(8) == 16 and weights_gb(8, 4) == 4
One conversation :: round(cache_gb(32, 8, 128, 8000), 2) == 1.05
How many fit :: people_at_once(24, 16, 1.05) == 5
Does not fit at all :: people_at_once(24, 140, 1.05) == 0
=== hint
`max(0, int((card_gb * 0.9 - weights) / cache_each))`
=== solution
def weights_gb(billions: float, bits: int = 16) -> float:
    return billions * bits / 8

def cache_gb(layers: int, kv_heads: int, head_size: int, tokens: int) -> float:
    return 2 * layers * kv_heads * head_size * tokens * 2 / 1e9

def people_at_once(card_gb: float, weights: float, cache_each: float) -> int:
    return max(0, int((card_gb * 0.9 - weights) / cache_each))
```

## What you have now

A calculation that takes ten seconds and can save a wrong purchase. In the experiment, try a model with 32 billion on a small card. Also notice what helps most: shorter conversations. If you halve the length, twice as many people fit.

Five people are on the card. What are they doing there?

```play Choose a card
look :: Try to serve 32 billion parameters on a 24 GB card.
select card = 16, 24, 48, 80 :: Memory of the card, GB
select model = 8, 14, 32, 70 :: Billions of parameters
select bits = 16, 8, 4 :: Bits per number
pick tokens = 8000:Chats, 32000:Long reports, 128000:Whole books :: People send
===
from gpumemory import weights_gb, cache_gb, people_at_once
import view
w = weights_gb(int(model), int(bits)); c = cache_gb({8: 32, 14: 40, 32: 64, 70: 80}[int(model)], 8, 128, tokens); n = people_at_once(int(card), w, c)
view.bars([("Weights", w / int(card), f"{w:.0f} GB", "bad" if w > int(card) * .9 else ""), ("One conversation", c / int(card), f"{c:.1f} GB")], f"Share of {card} GB")
view.say(f"{n} long conversations at once." if n else "Does not fit.", "good" if n else "bad")
```
