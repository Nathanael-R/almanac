---
title: Will it fit?
stage: The parts that do the work
file: gpumemory.py
gives: The size of card you need, before you rent it
prod: These numbers map straight to `gpu_memory_utilization=0.9` and `max_model_len` in vLLM. Cutting `max_model_len` in half doubles concurrent users on the exact same GPU, and most production apps never truly need a 128k window.
deep: self-hosting#Will it fit? | self-hosting#Plan the memory, line by line | inference#The KV cache
---
Before you rent a single GPU, you can work out on the back of an envelope whether your model will fit, and how many users it can actually serve at once. Every card's VRAM splits three ways: the model weights sitting permanently in memory (an 8B model in 16-bit precision needs 16 GB, or just 4 GB at 4-bit), a 10% safety reserve so PyTorch does not crash, and everything left over for live conversations.

That leftover slice holds the [[kv-cache]], which grows linearly with every token in an active chat. Round *down* when counting how many conversations fit into `card * 0.9 - weights`, because squeezing in one conversation too many triggers an out-of-memory crash that drops everyone on the GPU.

```build
=== task
`weights_gb` = billions of parameters × bits / 8. `cache_gb` = 2 × layers × kv_heads × head_size × tokens × 2 bytes, in billions. `people_at_once` gives the whole number of conversations that fit into `card × 0.9 - weights`, or 0 if the model itself does not fit.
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
