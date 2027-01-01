---
title: Transformers and attention
part: Foundations
minutes: 15
summary: How a model decides which earlier words matter, and why long context costs what it does.
book: 2:58-67
terms: transformer architecture attention query key value layers
---
After [the last chapter](#/c/tokens) your sentence is a row of tokens, and each token is a list of numbers. But a word alone means little. In "it was too big", what is "it"? The **transformer** is the kind of network that answers this question, and every large language model is one. Its central part is called **attention**.

After this chapter you can:

- explain query, key and value, and calculate an attention weight by hand
- name the parts of a transformer block, and say what each is for
- say why long prompts are slow and expensive, and what caching changes
- explain why the first word takes so long, and why output costs more than input

You need the dot product and softmax from [the maths chapter](#/c/maths-you-use). This is the hardest chapter of this part. If you get lost, read "Work through the numbers" with a pencil, and then go back.

## The problem attention solves

Read this sentence: "The trophy did not fit in the suitcase because it was too big." You know immediately that "it" means the trophy, and if the last word changed to "small", "it" would flip to the suitcase. An isolated token vector for `"it"` cannot know which one it means: its meaning only exists in relation to the words around it.

**Attention** is the mechanism that lets every token look across the sequence, decide which other tokens are relevant to it right now, and pull information from them. To pull that off, each token produces three vectors:

- a **query**: what am I looking for?
- a **key**: what kind of information do I offer?
- a **value**: what should I pass along if I get picked?

It is like a room full of people with name badges. "It" walks in and asks: which big thing are we talking about? That is its query. Everybody's badge is a key. The better a badge fits the question, the more closely "it" listens to what that person has to say, which is the value.

Now the same as a calculation. Take one token's query, compute its dot product against every token's key to measure how well they match, scale and pass those scores through softmax so they become weights summing to 1, and take that weighted blend of the values. Look at how the weights move in the lab:

```lab self-attention
```

```python run Attention in fifteen lines
import math

def softmax(xs):
    m = max(xs); e = [math.exp(x - m) for x in xs]
    return [x / sum(e) for x in e]

def attention(Q, K, V, causal=True):
    d = len(K[0]); out = []; weights = []
    for i, q in enumerate(Q):
        scores = [sum(a * b for a, b in zip(q, k)) / math.sqrt(d) for k in K]
        if causal:                      # a token may not look at the future
            scores = [s if j <= i else -1e9 for j, s in enumerate(scores)]
        w = softmax(scores)
        weights.append(w)
        out.append([sum(w[j] * V[j][c] for j in range(len(V))) for c in range(len(V[0]))])
    return out, weights

tokens = ["trophy", "suitcase", "it"]
K = [[3, 0], [0, 3], [1, 1]]
Q = [[1, 0], [0, 1], [3, 0.5]]          # "it" is looking for something trophy-like
V = [[1, 0], [0, 1], [0.5, 0.5]]
_, w = attention(Q, K, V)
for t, row in zip(tokens, w):
    print(f"{t:9s}", [round(x, 2) for x in row])
```

Read the last row of the output: "it" gives 98% of its attention to "trophy". The next section goes through that number step by step.

First, one more thing to see in this program. Look at the first row: "trophy" attends only to itself. That is not its choice. It is not allowed to look at the words after it. Flip `causal` to `False` and run it again. Now `"trophy"` can peek ahead at `"it"`. That bidirectional view is how encoder models such as embedders and rerankers read a whole passage at once. Text generators have to stay **causal** (masking out future positions with a huge negative score before softmax), because when generating token by token the future does not exist yet: if training let them peek ahead, they would just copy the answer instead of learning to predict it.

## Work through the numbers

Take a pencil for this one. We follow the word "it" through the program above. The token `"it"` had the query `[3, 0.5]`. Its raw dot product with `"trophy"` (`[3, 0]`) is `9`, with `"suitcase"` (`[0, 3]`) is `1.5`, and with itself (`[1, 1]`) is `3.5`. Divide each score by `√2` and pass them through softmax: `"trophy"` takes almost all of the weight, so the output vector for `"it"` becomes nearly a copy of trophy's *value*. Pronoun resolution, reduced to a few multiplications.

Why bother dividing by `√d`? As vectors grow longer, dot products naturally grow larger in magnitude. Feed very large numbers into softmax and it turns sharp and all-or-nothing: one weight becomes `0.99999` and the rest become `0`. In that flat region, the gradient shrinks to almost zero and training stalls. Dividing by `√d` keeps scores in the well-behaved zone where softmax stays responsive and learning continues smoothly.

Of course, in a real model nobody hand-crafts `[3, 0.5]` by hand. Every attention head owns three learned weight matrices (`W_Q`, `W_K`, `W_V`) that project each token's current hidden vector into its query, key, and value automatically, tuned across trillions of tokens of training.

## Order must be added

Attention finds out which words belong together. There is something it does not notice.

If you stare closely at our attention function above, you will spot something surprising: nowhere does it use the index `i` of a token except in the causal mask. Without position information, attention treats a sentence as an unordered set of vectors: `"dog bites man"` and `"man bites dog"` produce the exact same attention scores for `"bites"`.

Modern models fix this with **Rotary Position Embeddings (RoPE)**: before computing dot products, each token's query and key vectors are rotated by an angle proportional to its position in the sequence. The program below asks, for both sentences, what the word "bites" has gathered. The first two lines are without position, the last two with rotation. Watch which pair is equal.

```python run Without position, attention cannot tell word order
import math
def attend(q, vectors):
    s = [sum(a * b for a, b in zip(q, v)) for v in vectors]
    e = [math.exp(x) for x in s]
    return [round(sum(w / sum(e) * v[c] for w, v in zip(e, vectors)), 4) for c in range(2)]

dog, bites, man = [1, 0], [0.9, 0.2], [0, 1]
print("dog bites man:", attend(bites, [dog, bites, man]))
print("man bites dog:", attend(bites, [man, bites, dog]))

def rotate(v, pos, speed=0.8):                     # RoPE: turn the vector by its position
    a = pos * speed
    return [v[0] * math.cos(a) - v[1] * math.sin(a), v[0] * math.sin(a) + v[1] * math.cos(a)]
def attend_rope(pos, vectors):
    q = rotate(vectors[pos], pos)
    s = [sum(a * b for a, b in zip(q, rotate(v, i))) for i, v in enumerate(vectors)]
    e = [math.exp(x) for x in s]
    return [round(sum(w / sum(e) * v[c] for w, v in zip(e, vectors)), 4) for c in range(2)]
print("with rotation:")
print("dog bites man:", attend_rope(1, [dog, bites, man]))
print("man bites dog:", attend_rope(1, [man, bites, dog]))
```

Rotation has an elegant geometric payoff: the dot product between two rotated vectors depends only on the *difference* in their angles, that is, how far apart the two tokens sit, not their absolute page numbers. That relative property is a big reason modern models generalise cleanly and can even be extended to longer context windows than they originally trained on.

## The whole block

You now have the heart of the machine. The rest of it is quickly told.

Attention lets tokens exchange information, but a transformer layer does not stop there. After tokens talk to each other, each token passes individually through a **feed-forward network** that transforms and enriches what it just gathered, before handing its updated vector up to the next layer. Modern models stack dozens of these blocks on top of one another so simple word links gradually build into rich reasoning.

```flow Inside each of dozens of layers
Tokens in | as vectors, with position -> Attention | tokens exchange information -> Feed-forward | each token is processed alone -> Out | added to the input and passed up
```

Four architectural pieces make that stack actually work at scale:

- **Multiple heads** run attention in parallel with separate smaller projections. One head can track pronouns, another can match opening and closing brackets, and another can copy names from earlier in the document, all in the same layer.
- **Residual connections** add each sub-layer's output back onto its input rather than replacing it. That creates a clean highway through dozens of layers so gradients flow smoothly during training and early facts are not washed out.
- **Position** has to be injected explicitly, because raw attention treats tokens like an unordered bag. Most modern models rotate each token's query and key vectors according to its position (RoPE, which we unpack below).
- **Mixture of experts (MoE)** replaces one giant feed-forward network with many smaller specialist networks plus a lightweight router. Each token only activates a few experts, giving the model huge total capacity without paying the full compute bill on every token.

## Shapes through one layer

To see where the work and the memory go, follow the size of the data through one layer.

Reading the matrix shapes through a single transformer layer demystifies where compute and memory actually go. Take a typical 8B-class setup: `n` tokens, model width `d = 4096`, split across 32 heads of width 128 each.

| Step | Shape |
|---|---|
| Tokens in | n × 4096 |
| Queries, keys, values per head | 32 × n × 128 |
| Scores per head | 32 × n × n |
| Heads joined and mixed | n × 4096 |
| Feed-forward, wide then narrow | n × 16,384 → n × 4096 |
| After the last layer: scores for each vocabulary entry | n × vocabulary |

Notice the `32 × n × n` row: that is the quadratic bottleneck staring right back at you. Also notice the final row: during training, the model predicts the next token at every position simultaneously, so it uses all `n` rows. While generating an answer for a user, only the *very last* row of that final table is needed to pick the next token.

## Why long context is expensive

When you send a prompt of `n` tokens, causal attention compares every token against every token before it. That means the number of pairwise comparisons grows with the square of the length (`n²`): doubling a prompt roughly quadruples the attention work required to digest it.

Once the prompt has been read and generation starts, the model avoids recomputing earlier tokens by caching every layer's keys and values in GPU memory. That store is the **KV cache**. It speeds up decoding enormously, but it grows linearly with every token in the conversation and multiplies by every concurrent user on the server. When engineers run into GPU memory pressure or batch-size limits in Part 7, the KV cache is usually the main bottleneck.

```note contexttrace Causal masks, heads, and KV cache growth in code
In **Attention**, you see every cost factor directly in Python. `attend.py` (`soft_weights`, `attend`) runs scaled dot-product lookup, and `selfattend.py` (`weights`) sets future positions `j > i` to `-math.inf` when `causal=True`. `heads.py` (`split_heads`, `join_heads`) partitions each vector across parallel heads, which `layer.py` (`MultiHead`) projects through `q`, `k`, `v`, and `out` matrices. Finally, `kvcache.py` (`CachedAttention.step`) appends each new token's key and value instead of recomputing history, while `cache_bytes` calculates exact cache RAM per token.
```

## Making attention cheaper

Because naive attention scales poorly in both memory and time, nearly every modern model and serving engine layers optimisations on top of it. You do not have to implement them, but knowing what each trades off helps you read model cards and structure your prompts intelligently.

| Idea | What it does | Cost |
|---|---|---|
| Flash attention | Same result, computed in blocks that suit GPU memory | None |
| Grouped-query attention | Several query heads share one set of keys and values, so the KV cache shrinks | Slight quality loss |
| Sliding window | Each token sees only recent ones in some layers | Long links must travel through layers |
| Sparse or linear variants | Compare with fewer tokens, or a summary | Varies: test recall |
| Prefix caching | Reuses keys and values of an identical beginning | Only helps if the start is *exactly* the same |

That last row is the one you control directly every day. **Prefix caching** (often called prompt caching in provider APIs) lets the server skip recomputing the KV cache for any prompt prefix it has already processed, slashing both latency and input cost. Because each token's keys and values depend on everything before it, changing even a single timestamp or user name on line 1 invalidates the entire cache. Always structure prompts from most static to most dynamic: system instructions, tool schemas, and shared documents at the top; per-request metadata and the user's question at the bottom.

```note pitfall Dynamic line 1 silently busts your prompt cache
Put `Current time: 2026-04-12T09:14:22Z`, a user ID, or a non-deterministically sorted tool list at the top of your system prompt and prefix caching drops to a 0% hit rate without a single warning. On a 12,000-token shared prefix at 50,000 requests per day, losing a 90% cache discount turns a ~$100/day prefill bill into ~$1,000/day and adds 1–2 seconds to every user's time to first token. Log `cache_read_input_tokens` on every call and alert if the hit rate collapses.
```

## Long context is not free recall

So a long prompt is slow and expensive. Is it at least reliable?

A headline like "1,000,000-token context window" tells you how much text the API will *accept*, not how evenly the model pays attention to every sentence inside it. Models recall facts near the beginning and end of a long prompt much more reliably than facts buried in the middle, and padding a prompt with loosely relevant pages dilutes attention weights across the board.

Treat context like working memory, not a dumping ground. Retrieve only what actually matters, place your critical instructions and the user's question near the end where attention is sharp, and always evaluate recall at the real prompt lengths your users hit in production.

## Three families

One detail has come up twice: whether a word may look at the words after it. That one choice divides all transformers into families.

The exact same transformer building block produces three distinct families of models depending on which tokens are allowed to attend to which:

- **Encoder** (bidirectional attention across the whole input): excels at understanding a fixed passage in full, which is why embedding models, classifiers, and cross-encoder rerankers are almost always encoders.
- **Decoder** (causal attention looking only at earlier tokens): built for generating text one token at a time. Virtually every modern chat and reasoning model is a decoder-only transformer.
- **Encoder–decoder** (reads the full input bidirectionally, then generates output causally): still common in speech recognition (such as Whisper) and specialised translation models.

```note production Match the transformer family to the job
Using a large decoder LLM for every step is the easiest way to overpay and miss latency targets. In production, reach for compact bidirectional encoders (BGE, E5, DeBERTa, or hosted embedding and reranker APIs) for retrieval, routing, moderation, and classification. They run in 10–50 ms for pennies per million tokens. Reserve decoder LLMs for synthesis, reasoning, and open-ended generation, and use specialised encoder–decoder models like Whisper for audio transcription rather than pushing raw media through a flagship model unless you need cross-modal reasoning.
```

## What this explains in daily work

Even if you never write a single line of PyTorch, carrying this mental model of attention and the KV cache explains four production puzzles that trip teams up every week:

- *"Why does the first token take so long on big prompts?"* Before generating anything, the model has to process your entire input in one pass called **prefill**. Once prefill populates the KV cache, each subsequent token only computes one new row, so streaming feels much faster.
- *"Why are output tokens several times more expensive than input tokens?"* During prefill, GPUs crunch thousands of input tokens in parallel with high utilisation. During generation, tokens must be produced strictly one after another, reading the entire model's weights and KV cache from memory for each single token.
- *"Why did it ignore my rule buried on page 40 of an 80-page prompt?"* Every token in the window competes for softmax attention weight. Cutting irrelevant clutter gives the instructions and facts that actually matter a louder voice.
- *"Why can't it go back and fix a bad opening sentence?"* A decoder can only append new tokens; it cannot erase what it already emitted. Giving the model room to think first (or running a second verification pass) is how you give it a chance to check its own work before committing.

## What to remember

- Attention lets every token ask all others for information: a query is compared with keys, and the values are blended.
- A block is attention plus a feed-forward network. A model is dozens of blocks.
- The work of reading grows with the square of the length. The KV cache saves work, and costs memory.
- A cache only helps if the start of the prompt is exactly the same. Put what is stable first.
- Encoders read, decoders write. Use a small encoder for search and sorting.

You know how the machine is built. [The next chapter](#/c/how-models-are-made) is about how it learns, and what each stage of training leaves behind. To write attention yourself, build [the attention project](#/b/attention).

```quiz
Q: What does causal masking prevent?
- Tokens attending to themselves
+ Tokens attending to later tokens
- The model using too much memory
> When generating, later tokens do not exist yet, so training must hide them.

Q: You double the prompt length. What happens to the raw number of attention comparisons?
- Doubles
+ Roughly quadruples
- Stays the same
> Each token is compared with all earlier ones, so the count grows with the square of the length.

Q: Two requests share the first 5,000 tokens except for the date in the first line. How much can prefix caching reuse?
- 4,990 tokens
+ Almost nothing
- Everything after the date
> Keys and values depend on all earlier tokens. After the first difference, everything must be computed again. Put changing text last.

Q: Why does time to first token grow with prompt length, while the time per later token grows much less?
+ The whole prompt is processed once before the first token
- The network is slower for long prompts
- The model thinks longer about long prompts
> Prefill handles all input. Afterwards the KV cache means each step only processes the newest token.
```
