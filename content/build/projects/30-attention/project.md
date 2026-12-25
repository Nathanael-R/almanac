---
title: Attention, by hand
level: Medium
summary: The transformer is the architecture inside every modern language model. Build its signature mechanism, self-attention, along with causal masks, positions, and a KV cache on numbers small enough to inspect by hand.
teaches: Queries, keys and values, causal masks, positions, transformer blocks, KV cache
milestones: The parts that do the work :: Attention works on numbers you can check | The working program :: A complete GPT runs, slow and fast, and you can size any model
run: python run.py
---
```play Who looks at whom?
select last = tired, wide :: The sentence ends with
check mask = off :: Words may only look back
===
from selfattend import weights
from tinywords import vectors
import view
text = f"the animal did not cross the street because it was too {last}"
ws = text.split(); w = weights(vectors(text), causal=mask)
keep = [1, 6, 8, 11]  # animal, street, it, and the last word
view.grid([[w[i][j] for j in keep] for i in keep], [ws[j] for j in keep], [ws[i] for i in keep], "Each row: where this word looks")
view.say(f"“{last}” looks at the {ws[max((1, 6), key=lambda j: w[11][j])]}. “It” cannot decide yet: only in a second layer, after “{last}” has passed on what it found, would it know. The vectors are hand-made here and learned in a real model.")
```

## Where you see this in real products

Understanding attention turns cryptic model cards and infrastructure bills into transparent engineering trade-offs:

- **Reading model specifications.** When a release note says "32 layers, 32 attention heads, 128k context window," you are looking at the exact dimensions of the blocks you wire together in this project.
- **Understanding API pricing and latency.** Output tokens cost several times more than input tokens largely because generating each new token re-reads the growing KV cache one step at a time. That same cache is also why prompt caching can cut costs dramatically when many requests share a long system prompt or document prefix.
- **Diagnosing GPU memory limits.** When a self-hosted model crashes with an out-of-memory error on long conversations, the culprit is usually not the model weights themselves, which stay fixed, but the KV cache expanding with every concurrent user and token.

## What to look for on an engineering team

Very few AI engineers write attention kernels from scratch at work, yet almost everyone has to reason about them when picking a model, estimating GPU capacity, or figuring out why a 50,000-token prompt suddenly got slow. In config files and serving logs you will see names like `num_attention_heads`, `hidden_size`, `flash_attention_2`, and `max_position_embeddings`. After finishing this project, none of those will feel like opaque jargon: each one maps directly to a line of Python you wrote and checked yourself.

## Production stack, trade-offs, and what blows up

The pure-Python attention loops and KV cache you build here make every matrix multiply inspectable; in production, serving engines like `vLLM`, `SGLang`, and `TensorRT-LLM` run fused GPU kernels (`FlashAttention`, `PagedAttention`, grouped-query attention, and FP8/INT8 KV-cache quantization) to keep GPUs saturated across concurrent users. The trade-off is memory versus quality and latency: aggressive KV quantization or sliding-window attention fits far more concurrent requests on one GPU, while full-precision long context preserves needle-in-a-haystack recall at steep VRAM and time-to-first-token cost.

- **Underestimating KV-cache growth under concurrent long-context traffic:** model weights fit comfortably, yet a spike of 32k-token sessions exhausts GPU VRAM, triggering OOM crashes or severe request queuing.
- **Busting prefix-cache reuse with per-request boilerplate:** placing a changing user ID or timestamp before a shared 20k-token system prompt forces full prefill recomputation on every turn, multiplying latency and GPU burn.
- **Extrapolating beyond the model's trained context window:** attention scores degrade silently past `max_position_embeddings`, causing subtle retrieval drops and mid-context amnesia long before any hard error fires.
