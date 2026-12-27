---
title: No looking ahead
stage: The parts that do the work
file: selfattend.py
gives: Every word looks at the others, but never at the future
prod: GPT, Claude and Llama use a [[causal-mask]], so each word only sees the words before it. Models like BERT can read in both directions. That makes them good for search, but they can't write text one word at a time.
deep: transformers#The whole block | transformers#Three families
---
In **self-attention**, the words of one text look at each other. During training, a model sees the finished sentence and must guess each next word. If it could peek, it would learn nothing. So the scores for later words are set to minus infinity, and after the softmax they are exactly 0.

```build
=== task
Return a square table: row `i` holds the weights of word `i` over all words. Use each vector as query and key. With `causal=True`, words may look at themselves and backwards only.
=== starter
import math
from attend import soft_weights

def weights(vectors: list[list[float]], causal: bool = True) -> list[list[float]]:
    scale = math.sqrt(len(vectors[0]))
    table = []
    for i, q in enumerate(vectors):
        scores = [sum(a * b for a, b in zip(q, k)) / scale for k in vectors]
        table.append(soft_weights(scores))
    return table
=== lines
for i, q in enumerate(vectors) :: Every word is compared with every word. Twice the text means four times the work. This **quadratic** growth is why long contexts are slow and expensive.
table.append(soft_weights(scores)) :: Set `scores[j] = -math.inf` for `j > i` **before** the softmax. Setting weights to 0 afterwards leaves rows that no longer add up to 1.
=== check
Rows add up to 1 :: all(abs(sum(r) - 1) < 1e-9 for r in weights(vectors("the animal was tired")))
No peeking :: weights(vectors("the animal was tired"))[0] == [1.0, 0.0, 0.0, 0.0]
Without the mask, all are seen :: weights(vectors("the animal was tired"), causal=False)[0][3] > 0
“it” finds the animal :: _it() == "animal"
=== helpers
from tinywords import vectors
def _it():
    t = "animal cross because it"
    r = weights(vectors(t))[3][:3]
    return t.split()[r.index(max(r))]
=== hint
`if causal: scores = [s if j <= i else -math.inf for j, s in enumerate(scores)]`
=== solution
import math
from attend import soft_weights

def weights(vectors: list[list[float]], causal: bool = True) -> list[list[float]]:
    scale = math.sqrt(len(vectors[0]))
    table = []
    for i, q in enumerate(vectors):
        scores = [sum(a * b for a, b in zip(q, k)) / scale for k in vectors]
        if causal:
            scores = [s if j <= i else -math.inf for j, s in enumerate(scores)]
        table.append(soft_weights(scores))
    return table
```

```play See the mask
check causal = on :: Only look back
===
from selfattend import weights
from tinywords import vectors
import view
t = "the animal was too tired"
view.grid(weights(vectors(t), causal), t.split(), title="Row looks at column")
```
