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

Read this sentence: "The trophy did not fit in the suitcase because it was too big." You know at once that "it" means the trophy. If it said "too small", "it" would be the suitcase. So the word "it" means nothing on its own. You have to look at the others.

That is what **attention** does. Each token looks at the others, decides which ones matter to it right now, and takes something from them. To do that, each token makes three lists of numbers:

- a **query**: what am I looking for?
- a **key**: what kind of information do I offer?
- a **value**: what should I pass along if I get picked?

It is like a room full of people with name badges. "It" walks in and asks: which big thing are we talking about? That is its query. Everybody's badge is a key. The better a badge fits the question, the more closely "it" listens to what that person has to say, which is the value.

Now as a calculation. Take the query of one token and compare it with the keys of all the others. How well do they match? Softmax turns these numbers into shares that add up to 1. Then you mix the values in these shares. Look at how the shares change in the lab:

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

First, look at the first row. "trophy" only looks at itself. It has no choice, because it isn't allowed to see the words after it. Set `causal` to `False` and run it again. Now `"trophy"` can see `"it"` as well.

Models that only **read** a text may look in both directions. Models that **write** must not. When they write, the next word doesn't exist yet. If they could see it in training, they would just copy it, and never learn to guess. So everything that comes later is covered up. This is called **causal**.

## Work through the numbers

Take a pencil for this one. We follow the word "it" through the program above. The token `"it"` had the query `[3, 0.5]`. Its raw dot product with `"trophy"` (`[3, 0]`) is `9`, with `"suitcase"` (`[0, 3]`) is `1.5`, and with itself (`[1, 1]`) is `3.5`. Divide each score by `√2` and pass them through softmax: `"trophy"` takes almost all of the weight, so the output vector for `"it"` becomes nearly a copy of trophy's *value*. Pronoun resolution, reduced to a few multiplications.

Why bother dividing by `√d`? As vectors grow longer, dot products naturally grow larger in magnitude. Feed very large numbers into softmax and it turns sharp and all-or-nothing: one weight becomes `0.99999` and the rest become `0`. In that flat region, the gradient shrinks to almost zero and training stalls. Dividing by `√d` keeps scores in the well-behaved zone where softmax stays responsive and learning continues smoothly.

In a real model, nobody thinks up numbers such as `[3, 0.5]`. Each head has three tables of its own (`W_Q`, `W_K`, `W_V`). They turn a token into its query, its key and its value. What is in these tables was learned in training, from trillions of tokens.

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

Turning has a clever effect. If you compare two words, only the **difference** between their angles matters. So the model sees how far apart they are, and not on which page they stand. That is why such a model can later be stretched to texts longer than those it was trained on.

## The whole block

You now have the heart of the machine. The rest of it is quickly told.

Attention lets the tokens talk to each other. But that isn't all. Afterwards, each one thinks for itself about what it has heard. This part is called the **feed-forward network**. Both together are one layer. A modern model has dozens of them on top of each other. At the bottom, it is about simple links between words, and further up, it becomes real understanding.

```flow Inside each of dozens of layers
Tokens in | as vectors, with position -> Attention | tokens exchange information -> Feed-forward | each token is processed alone -> Out | added to the input and passed up
```

Four more parts are needed to make this work with many layers:

- **Several heads** look at the text at the same time, and each looks for something else. One finds out what "it" means, another which bracket belongs to which, and a third looks for names.
- **Residual connections** mean that each layer only adds something, and doesn't replace what is there. So nothing gets lost on the way through many layers.
- **Position** has to be added. Otherwise, the model would see the words like tiles in a bag, without any order. Most models do it by turning numbers, which is called RoPE. We will look at it in a moment.
- **Mixture of experts (MoE)** means that there are many small networks instead of one big one. For each token, only a few are used. So a model can know a lot and still be quick.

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

While it writes, the model keeps notes on everything it has read. Otherwise, it would have to start over for each word. These notes are called the **KV cache**. They make it much faster, but they need memory: more with each word, and for each user. If a graphics card is full, it is usually because of them.

```note contexttrace Where you will build this
In **Attention**, you write every part yourself. `attend.py` lets a word look at the others. `selfattend.py` covers up what comes later. `heads.py` and `layer.py` let several readers work side by side. And `kvcache.py` keeps notes, so that nothing has to be worked out twice. It also tells you how much memory these notes need.
```

## Making attention cheaper

Simple attention gets slow with long texts, and needs a lot of memory. So nearly all models use a few tricks. You don't have to build them. But it helps to know what they are for, because you will read about them everywhere.

| Idea | What it does | Cost |
|---|---|---|
| Flash attention | Same result, computed in blocks that suit GPU memory | None |
| Grouped-query attention | Several query heads share one set of keys and values, so the KV cache shrinks | Slight quality loss |
| Sliding window | Each token sees only recent ones in some layers | Long links must travel through layers |
| Sparse or linear variants | Compare with fewer tokens, or a summary | Varies: test recall |
| Prefix caching | Reuses keys and values of an identical beginning | Only helps if the start is *exactly* the same |

You can use the last row every day. **Prefix caching** means that the server remembers the beginning of a prompt that it has already worked through. Next time, that is faster and costs much less.

But it has to be exactly the same. If there is a different name or time in the first line, everything after it is worked out again. So put what always stays the same at the top: instructions, tools, shared documents. Put what changes at the bottom, such as the question.

```note pitfall One line at the top can make everything ten times as expensive
A provider can reuse the beginning of a prompt, if it is **exactly** the same each time. If you put the time of day in the first line, it is never the same. Nothing breaks and nobody warns you. You just pay.

An example: 12,000 tokens of fixed rules, 50,000 times a day. With reuse, that is about $100 a day. Without it, it is about $1,000. And everybody waits a second or two longer. So put what changes at the end, and check how much is really being reused.
```

## Long context is not free recall

So a long prompt is slow and expensive. Is it at least reliable?

"1,000,000 tokens" only tells you how much a model **accepts**. It doesn't mean that it reads everything equally well. Models remember the beginning and the end best. Something in the middle is easily overlooked. And the more unimportant text there is, the less attention is left for the important parts.

So think of it as a desk, and not as a cellar. Put only what you need on it. Put your question and the most important rules near the end. And test with texts that are as long as the real ones.

## Three families

One detail has come up twice: whether a word may look at the words after it. That one choice divides all transformers into families.

From the same building block, you can make three kinds of models. What matters is who is allowed to look at whom:

- **Encoder**: each word sees all the others, before and after it. It is good at **understanding** a text. Models for searching and sorting are usually built like this.
- **Decoder**: each word only sees those before it. It is good at **writing**. Nearly all chat models are built like this.
- **Encoder–decoder**: first reads everything, and then writes. This is used for translating and for turning speech into text, for example in Whisper.

```note production You don't always need the big one
It is easy to use a large chat model for everything. It is also slow and expensive. For finding, sorting and checking, there are small models that only read and don't write. They need a few hundredths of a second, and cost very little. Keep the large model for what it is good at: thinking and writing.
```

## What this explains in daily work

Even if you never build a model, this helps you to understand four things that will puzzle you at work:

- *"Why does the first word take so long?"* First, the model has to read your whole text. This is called **prefill**. Then it has its notes, and each further word comes quickly.
- *"Why does writing cost more than reading?"* When reading, a graphics card can work on thousands of tokens at once. When writing, it has to do one after the other. So most of it has nothing to do.
- *"Why did it ignore my rule on page 40?"* All the tokens compete for attention. If you leave out what isn't important, more is left for your rule.
- *"Why doesn't it correct its bad first sentence?"* It can only add something, never rub it out. So let it think first, or let it check its answer in a second round.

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
