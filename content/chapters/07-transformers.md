---
title: Transformers and attention
part: Foundations
minutes: 14
summary: How a model decides which earlier words matter, and why long context costs what it does.
book: 2:58-67
terms: transformer architecture attention query key value layers
---
## The problem attention solves

In "The trophy did not fit in the suitcase because it was too big", what is "it"? Each token needs to gather information from other tokens. Attention lets it decide which ones.

Every token produces three vectors:

- a **query**: what am I looking for?
- a **key**: what do I offer?
- a **value**: what do I pass on if chosen?

Compare one token's query with every key, turn the scores into weights with softmax, and take the weighted mix of values.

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

Change `causal` to `False`. Now the first token can see the third. That is how encoder models such as embedders work. Generators must stay causal, because the future has not been written yet.

## The whole block

```flow Inside each of dozens of layers
Tokens in | as vectors, with position -> Attention | tokens exchange information -> Feed-forward | each token is processed alone -> Out | added to the input and passed up
```

- **Multiple heads** run attention several times in parallel, each free to track something different.
- **Residual connections** add each layer's output to its input, so signals survive many layers.
- **Position** has to be injected, since attention itself ignores order. Most current models rotate the query and key vectors by position (RoPE).
- **Mixture of experts** routes each token to a few of many feed-forward networks. The model has more parameters but uses only some per token.

## Why long context is expensive

Every token is compared with every earlier token, so the work grows with the square of the length. While generating, the model keeps all earlier keys and values in memory. That store is the **KV cache**. It grows with every token and every user, and it is the reason for most of Part 7.

## Long context is not free recall

A model with room for a million tokens does not use them all equally well. Facts in the middle of a very long prompt are more easily missed than those at either end, and irrelevant text lowers quality. Put instructions and the question near the end, and test recall at the lengths you really use.

## Work through the numbers

In the snippet above, "it" has the query `[3, 0.5]`. Its score with "trophy" (`[3, 0]`) is 9, with "suitcase" (`[0, 3]`) 1.5, with itself (`[1, 1]`) 3.5. Divide by √2 and apply softmax: "trophy" gets nearly all the weight. So the output for "it" is almost a copy of trophy's *value*. The pronoun has been resolved by three multiplications.

Why divide by √d? With long vectors, dot products become large, and softmax of large numbers is nearly all-or-nothing. Then the slope is almost zero and learning stops. The division keeps scores in a range where training works.

In a real model nobody designs those vectors. Each head has learned matrices that turn a token's current vector into its query, key and value.

## Shapes through one layer

For `n` tokens, width `d = 4096`, and 32 heads:

| Step | Shape |
|---|---|
| Tokens in | n × 4096 |
| Queries, keys, values per head | 32 × n × 128 |
| Scores per head | 32 × n × n |
| Heads joined and mixed | n × 4096 |
| Feed-forward, wide then narrow | n × 16,384 → n × 4096 |
| After the last layer: scores for each vocabulary entry | n × vocabulary |

While generating, only the *last* row of that final table is needed to choose the next token.

## Order must be added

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

Rotation has a useful property: the score between two tokens depends on how far *apart* they are, not on where they stand. That is one reason models can be stretched to longer contexts than they were first trained on.

## Making attention cheaper

| Idea | What it does | Cost |
|---|---|---|
| Flash attention | Same result, computed in blocks that suit GPU memory | None |
| Grouped-query attention | Several query heads share one set of keys and values, so the KV cache shrinks | Slight quality loss |
| Sliding window | Each token sees only recent ones in some layers | Long links must travel through layers |
| Sparse or linear variants | Compare with fewer tokens, or a summary | Varies: test recall |
| Prefix caching | Reuses keys and values of an identical beginning | Only helps if the start is *exactly* the same |

The last row matters most to you. It is why prompt caching exists, and why one changed character at the top of a prompt throws the whole saving away.

## Three families

- **Encoder** (sees both directions): embeddings, classification, reranking.
- **Decoder** (sees only the past): all chat models.
- **Encoder–decoder**: speech recognition and some translation models.

## What this explains in daily work

- *"Why does the first token take so long?"* The whole prompt has to be processed once: **prefill**. After that each token only needs one more row.
- *"Why is output dearer than input?"* Prefill handles thousands of tokens in parallel. Output is one at a time.
- *"Why does it ignore my rule in the middle of 80 pages?"* Every token competes for attention with all the others. Fewer, relevant tokens give each one more weight.
- *"Why can't it go back and fix the beginning?"* A decoder only adds. Thinking first, or a second pass, is how it gets to revise.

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
