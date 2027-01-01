---
title: The causal mask: no looking ahead
stage: The parts that do the work
file: selfattend.py
gives: Every word looks at the others, but never at the future
prod: GPT, Claude and Llama use a [[causal-mask]], so each word only sees the words before it. Models like BERT can read in both directions. That makes them good for search, but they can't write text one word at a time.
deep: transformers#The whole block | transformers#Three families
---
In a text, every word looks at the others in the same text. This is called **self-attention**. With four words you get a table of 4 × 4 weights: row 3 says how much the third word takes from each word.

## The problem with the future

A language model learns to guess the next word. In training, it sees complete sentences, and at every position it has to guess what follows. But the following word is right there in the sentence. If the model were allowed to look at it, it would copy the answer and learn nothing.

So each word may only look at itself and at words **before** it. This rule is the [[causal-mask]].

## Why minus infinity?

You could calculate all weights and set the forbidden ones to 0. But then the row would no longer add up to 1:

```python
import math
from attend import soft_weights

scores = [1.0, 2.0, 3.0]
late = soft_weights(scores)
print([round(w, 2) for w in [late[0], late[1], 0.0]], "sum", round(late[0] + late[1], 2))

scores[2] = -math.inf
early = soft_weights(scores)
print([round(w, 2) for w in early], "sum", round(sum(early), 2))
```

```output
[0.09, 0.24, 0.0] sum 0.33
[0.27, 0.73, 0.0] sum 1.0
```

If you set the **score** to minus infinity before the softmax, the weight becomes exactly 0, and the others share the rest among them.

In a list comprehension you can choose between two values for each item:

```python
i = 1
print([f"see {j}" if j <= i else "hidden" for j in range(4)])
```

```output
['see 0', 'see 1', 'hidden', 'hidden']
```

```predict
Q: The text has four words, and the mask is on. What does the first row of the table look like?
- [0.25, 0.25, 0.25, 0.25] >> The first word may not see the other three, because they come later.
+ [1.0, 0.0, 0.0, 0.0] >> The first word can only look at itself. All of its weight goes there.
- [0.0, 0.0, 0.0, 0.0] >> A row always adds up to 1.
```

```build
=== task
`weights(vectors, causal)` returns the table. The loop goes through the words, with `i` as the number of the current one. What is missing: if `causal` is `True`, set the score of every **later** word (`j > i`) to `-math.inf`, before the softmax.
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

## What you have now

A table that shows which word looks at which. In the experiment, compare it with and without the mask. Models such as BERT do without the mask and look in both directions. That makes them good at understanding texts, but they cannot write one word after another.

Notice something else: every word is compared with every word. Twice as much text means **four times** as much work. That is why long texts are slow and expensive.

Each word has asked one question so far. In real sentences it has several.

```play See the mask
check causal = on :: Only look back
===
from selfattend import weights
from tinywords import vectors
import view
t = "the animal was too tired"
view.grid(weights(vectors(t), causal), t.split(), title="Row looks at column")
```
