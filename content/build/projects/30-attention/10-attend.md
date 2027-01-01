---
title: Attention: a lookup that blends its answers
stage: The parts that do the work
file: attend.py
gives: A lookup that blends answers instead of picking one
prod: You'll see this written as `softmax(QKᵀ/√d)V`. Searching with embeddings is nearly the same calculation, except that it picks the top results where attention blends them all.
deep: transformers#The problem attention solves | maths-you-use#Softmax: scores into probabilities
---
Read this sentence: "The animal did not cross the street because **it** was tired." What does *it* refer to? To the animal, of course. You connected two words that stand far apart. A language model has to do the same, and the mechanism is called [[attention]]: a way for one word to fetch information from other words.

## Three roles

Think of a dictionary in Python. You have a key, and you get exactly the value that belongs to it. Attention is a softer version of this:

- The **query** says what the word is looking for.
- Each word offers a **key**, which says what it is about.
- Each word also has a **value**, the information it passes on.

The query is compared with all keys. The result is not one value but a **mixture** of all values, mostly from the keys that match best.

## Step 1: compare

The dot product measures how well a query and a key match. The result is then divided by the square root of the length of the vector. Long vectors give large sums, and dividing keeps them at a sensible size:

```python
import math

query = [2.0, 0.0]
keys = {"animal": [2.0, 0.0], "street": [0.0, 2.0], "tired": [1.0, 1.0]}
for word, key in keys.items():
    score = sum(q * k for q, k in zip(query, key)) / math.sqrt(len(query))
    print(word, round(score, 2))
```

```output
animal 2.83
street 0.0
tired 1.41
```

## Step 2: turn scores into weights

The weights should be positive and add up to 1, like shares. The [[softmax]] function does that, and larger scores get clearly larger shares:

```python
from attend import soft_weights

print([round(w, 2) for w in soft_weights([2.83, 0.0, 1.41])])
```

```output
[0.77, 0.05, 0.19]
```

## Step 3: mix the values

Multiply each value by its weight and add them up:

```python
weights = [0.75, 0.25]
values = [[10.0, 0.0], [0.0, 20.0]]
print([sum(w * v[i] for w, v in zip(weights, values)) for i in range(2)])
```

```output
[7.5, 5.0]
```

Why a mixture, and not simply the best match? Because a model has to **learn**. If a weight changes a little, a mixture changes a little too, so training can find out which direction helps. A hard choice jumps, or does not change at all.

```predict
Q: All keys are exactly the same. What does attention return?
- The first value >> A hard choice would do that. Here every key counts.
+ The average of all values >> Equal scores give equal weights, so every value contributes the same.
- Nothing, there is no best match >> The weights always add up to 1, even if nothing stands out.
```

```build
=== task
`attend(query, keys, values)` returns the mixture. At the moment it picks the value of the best key.

1. Calculate a score for each key: the dot product with the query, divided by the square root of `len(query)`.
2. Turn the scores into weights with `soft_weights`.
3. For each position `i`, add up `weight × value[i]` over all values.
=== starter
import math

def soft_weights(scores: list[float]) -> list[float]:
    top = max(scores)
    powers = [math.exp(s - top) for s in scores]
    return [p / sum(powers) for p in powers]

def attend(query: list[float], keys: list[list[float]], values: list[list[float]]) -> list[float]:
    scores = [sum(q * k for q, k in zip(query, key)) for key in keys]
    return values[scores.index(max(scores))]
=== lines
sum(q * k :: Long vectors give large sums, and softmax of large numbers puts everything on one word. Then nothing can be learned. Dividing by `math.sqrt(len(query))` keeps the scores calm. That is the "scaled" in **scaled dot-product attention**.
return values[scores.index( :: A hard pick. It works, but has no slope, so training cannot improve it. The blend does: each weight can move a little.
=== check
Equal keys, equal mix :: attend([1.0], [[1.0], [1.0]], [[0.0], [10.0]]) == [5.0]
Mostly the best match :: attend([10.0, 0.0], [[10.0, 0.0], [0.0, 10.0]], [[1.0], [0.0]])[0] > 0.99
Scores are scaled :: abs(attend([1.0] * 4, [[1.0] * 4, [0.0] * 4], [[1.0], [0.0]])[0] - 0.8808) < 1e-3 :: Divide by √4 = 2 before the softmax.
Mixes whole vectors :: attend([1.0], [[1.0], [1.0]], [[0.0, 2.0], [4.0, 2.0]]) == [2.0, 2.0]
=== hint
`w = soft_weights([... / math.sqrt(len(query)) for key in keys])`, then for every position `i`: `sum(w[j] * values[j][i] for j in range(len(values)))`.
=== solution
import math

def soft_weights(scores: list[float]) -> list[float]:
    top = max(scores)
    powers = [math.exp(s - top) for s in scores]
    return [p / sum(powers) for p in powers]

def attend(query: list[float], keys: list[list[float]], values: list[list[float]]) -> list[float]:
    scale = math.sqrt(len(query))
    w = soft_weights([sum(q * k for q, k in zip(query, key)) / scale for key in keys])
    return [sum(w[j] * values[j][i] for j in range(len(values))) for i in range(len(values[0]))]
```

## What you have now

The formula you will find in every paper on this subject: `softmax(QKᵀ/√d)V`. Now you know what it says. Compare, turn into shares, mix.

One word can look something up. In a text, **every** word does this, and then a new question arises: at which words may it look?
