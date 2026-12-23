---
title: Several questions at once
stage: The parts that do the work
file: heads.py
gives: A model that can track grammar, topic and names at the same time
prod: `num_attention_heads: 32` in a `config.json`. Many models share keys and values between heads, called **grouped-query attention**, to save memory.
deep: transformers#Shapes through one layer | transformers#Making attention cheaper
---
One word may need several things: its subject, its verb, the topic. One set of weights cannot express that. So the vector is cut into equal parts, and each part does its own attention. These are the [[attention-head|heads]].

```build
=== task
`split_heads` cuts each vector into `n` equal parts and returns one list of short vectors per head. `join_heads` puts them back. Raise `ValueError` if the length cannot be divided.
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
