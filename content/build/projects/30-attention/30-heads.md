---
title: Attention heads: several questions at once
stage: The parts that do the work
file: heads.py
gives: A model that can track grammar, topic and names at the same time
prod: Look for `num_attention_heads` in a model's `config.json`. It's often 32 or 64. Newer models let several heads share the same keys and values, called **grouped-query attention**, which saves a lot of memory.
deep: transformers#Shapes through one layer | transformers#Making attention cheaper
---
"The cat that chased the mice slept." To understand *slept*, a model needs several things: who slept (the cat, not the mice), when, and what the text is about. A single set of weights can only give one compromise of all of these.

So the model runs several lookups side by side. Each one is called an [[attention-head|attention head]] and can specialise in something else.

## Cut, do not copy

You could give each of eight heads the whole vector. That would be eight times the work. Instead the vector is **cut** into eight parts, and each head works with its own part. All of them together cost as much as one big head.

```python
vector = [1, 2, 3, 4, 5, 6]
size = 2
for h in range(3):
    print("head", h, vector[h * size:(h + 1) * size])
```

```output
head 0 [1, 2]
head 1 [3, 4]
head 2 [5, 6]
```

Head number `h` gets the numbers from `h * size` up to, but not including, `(h + 1) * size`.

This only works if the length can be divided evenly. `%` gives the remainder of a division:

```python
print(512 % 8, 10 % 4)
print(512 // 8)
```

```output
0 2
64
```

## Put it back together

Afterwards the parts of each word are joined in the same order. `zip(*heads)` regroups the lists: from "for each head, all words" to "for each word, all heads". And `sum(parts, [])` joins lists:

```python
heads = [[["a1"], ["b1"]], [["a2"], ["b2"]]]
for parts in zip(*heads):
    print(parts, "->", sum(parts, []))
```

```output
(['a1'], ['a2']) -> ['a1', 'a2']
(['b1'], ['b2']) -> ['b1', 'b2']
```

Two words, a and b, and two heads. Now the two parts of each word are together again.

```predict
Q: A model has vectors with 4,096 numbers and 32 heads. How many numbers does each head work with?
- 4,096 >> That would be copying, and 32 times the work.
+ 128 >> 4,096 divided by 32. That is why more heads do not make the calculation more expensive.
- 32 >> That is the number of heads.
```

```build
=== task
1. `split_heads(vectors, n)` returns one list for each head, and in it the short part of **every** word. If the length cannot be divided by `n`, raise a `ValueError`.
2. `join_heads(heads)` does the reverse: one long vector for each word.
=== starter
def split_heads(vectors: list[list[float]], n: int) -> list[list[list[float]]]:
    return [vectors for _ in range(n)]

def join_heads(heads: list[list[list[float]]]) -> list[list[float]]:
    return heads[0]
=== lines
return [vectors for _ in range(n)] :: Copying makes `n` times the work. Cutting costs nothing extra: eight heads of 64 numbers are as cheap as one of 512. That is why more heads are free, and why `hidden_size` must divide evenly.
return heads[0] :: Put the parts next to each other again, in the same order. In code from papers you will see `reshape` and `transpose` here, the usual place for **shape bugs**.
=== check
Cuts in parts :: split_heads([[1, 2, 3, 4]], 2) == [[[1, 2]], [[3, 4]]]
Keeps all words :: len(split_heads([[1, 2], [3, 4], [5, 6]], 2)[0]) == 3
There and back :: join_heads(split_heads([[1, 2, 3, 4], [5, 6, 7, 8]], 2)) == [[1, 2, 3, 4], [5, 6, 7, 8]]
Refuses uneven sizes :: _raises()
=== helpers
def _raises():
    try: split_heads([[1, 2, 3]], 2)
    except ValueError: return True
    return False
=== hint
`size = len(vectors[0]) // n`, head `h` gets `v[h * size:(h + 1) * size]` of every vector. To join: `[sum(parts, []) for parts in zip(*heads)]`.
=== solution
def split_heads(vectors: list[list[float]], n: int) -> list[list[list[float]]]:
    width = len(vectors[0])
    if width % n:
        raise ValueError(f"{width} numbers cannot be shared by {n} heads")
    size = width // n
    return [[v[h * size:(h + 1) * size] for v in vectors] for h in range(n)]

def join_heads(heads: list[list[list[float]]]) -> list[list[float]]:
    return [sum(parts, []) for parts in zip(*heads)]
```

## What you have now

Several lookups for the price of one. In the data sheet of a model, `num_attention_heads` tells you how many there are. If you ever read real code, you will find `reshape` and `transpose` at this point. They do the same, and a mistake there is among the hardest to find.

Something is still missing, and it is surprising how long you can overlook it: the model does not know the **order** of the words.
