---
title: Calculate how much memory a model needs
stage: The working program
file: cli.py
gives: From six numbers on a web page to gigabytes
prod: Every open model has a `config.json` with these numbers in it. If someone asks whether a model fits on your GPU, you can work it out from that file without downloading 16 GB first.
deep: transformers | self-hosting | inference
---
"Will this model run on our card?" That is a question teams ask all the time, and many answer it by downloading 16 gigabytes and trying. You can work it out with a few multiplications, because you know every table in the model.

## Six numbers from the data sheet

Every open model comes with a file called `config.json`. For Llama 3 8B it says:

| Number | Value |
|---|---|
| layers | 32 |
| width of a vector | 4,096 |
| heads for queries | 32 |
| heads for keys and values | 8 |
| width of the feed-forward part | 14,336 |
| words in the vocabulary | 128,256 |

One line is new: there are fewer heads for keys and values than for queries. Several query heads **share** a key. This is called **grouped-query attention**, and it makes the KV cache four times smaller here.

## Count the tables

In each layer:

- queries and output: two tables of `width × width`
- keys and values: two tables of `width × (kv_heads × numbers per head)`
- feed-forward: three tables of `width × wide` (yours had two, this model has three)

Then there are two word tables for the whole model, one for reading and one for writing.

```python
width, heads, kv_heads = 4096, 32, 8
head = width // heads
print("numbers per head:", head)
print("a query table:", f"{width * width:,}")
print("a key table:  ", f"{width * kv_heads * head:,}")
```

```output
numbers per head: 128
a query table: 16,777,216
a key table:   4,194,304
```

## From numbers to gigabytes

Each number usually takes 16 bits, that is 2 bytes. Stored with only 4 bits, which is called [[quantization]], it is half a byte:

```python
n = 7_000_000_000
print(f"{n * 2 / 1e9:.1f} GB with 16 bits, {n / 2 / 1e9:.1f} GB with 4 bits")
```

```output
14.0 GB with 16 bits, 3.5 GB with 4 bits
```

`1e9` is a billion. The cache for the conversations comes on top.

```predict
Q: A model needs 16 GB for its weights, and the card has 24 GB. Each long conversation takes 1 GB of cache. How many fit at once?
- 24 >> The weights take up 16 GB of it.
+ About 8 >> 24 minus 16 leaves 8 GB. In practice a little less, because the system needs some memory too.
- As many as you like, the model fits >> Every conversation needs its own cache.
```

```build
=== task
`main` is finished. In `parameters`, two lines are wrong:

1. The tables for keys and values are `width × kv_heads × head` in size, not `width × width`.
2. Count the word table **twice**.

With the numbers for Llama 3 8B, the result has to be 8.03 billion.
=== starter
import random
from kvcache import cache_bytes
from tinygpt import TinyGPT
from tinywords import VEC

USAGE = """python run.py size LAYERS WIDTH HEADS KV_HEADS WIDE VOCABULARY TOKENS
python run.py write WORD...      let the untrained model go on"""

def parameters(layers: int, width: int, heads: int, kv_heads: int, wide: int, vocabulary: int) -> int:
    head = width // heads
    per_layer = 2 * width * width + 2 * width * width + 3 * width * wide
    return layers * per_layer + vocabulary * width

def main(argv: list[str]) -> int:
    try:
        match argv:
            case ["size", *numbers] if len(numbers) == 7:
                layers, width, heads, kv_heads, wide, vocabulary, tokens = map(int, numbers)
                n = parameters(layers, width, heads, kv_heads, wide, vocabulary)
                print(f"{n / 1e9:.2f} billion numbers")
                print(f"{n * 2 / 1e9:.1f} GB for the weights with 16 bits, {n / 2 / 1e9:.1f} GB with 4 bits")
                print(f"{cache_bytes(layers, kv_heads, width // heads, tokens) / 1e9:.2f} GB of memory for each text of {tokens} tokens")
            case ["write", *words] if words:
                names = sorted(set(VEC) | set(words))
                model = TinyGPT(len(names), 16, 2, 2, random.Random(1))
                print(*(names[i] for i in model.write([names.index(w) for w in words], 8)))
            case _:
                print(USAGE)
                return 2
    except (ValueError, ZeroDivisionError) as e:
        print(f"Error: {e}")
        return 1
    return 0
=== lines
2 * width * width :: Keys and values have fewer heads here. That is the trick that keeps the [[kv-cache]] small.
vocabulary * width :: One table to read words, another to write them.
=== check
Llama 3 8B has 8.03 billion :: round(parameters(32, 4096, 32, 8, 14336, 128256) / 1e9, 2) == 8.03
Fewer key heads, fewer numbers :: parameters(2, 64, 8, 2, 128, 100) < parameters(2, 64, 8, 8, 128, 100)
Prints gigabytes :: "16.1 GB" in _do(["size", "32", "4096", "32", "8", "14336", "128256", "8192"])[1]
And the memory for one text :: "1.07 GB" in _do(["size", "32", "4096", "32", "8", "14336", "128256", "8192"])[1]
Writes something :: _do(["write", "the", "animal"])[1].startswith("the animal")
Usage and errors :: [_do([])[0], _do(["size", "a", "1", "1", "1", "1", "1", "1"])[0]] == [2, 1]
=== helpers
import contextlib, io
def _do(a):
    b = io.StringIO()
    with contextlib.redirect_stdout(b): c = main(a)
    return c, b.getvalue()
=== hint
`cache_bytes(layers, kv_heads, head_size, tokens)` from `kvcache.py` does the second number.
=== solution
import random
from kvcache import cache_bytes
from tinygpt import TinyGPT
from tinywords import VEC

USAGE = """python run.py size LAYERS WIDTH HEADS KV_HEADS WIDE VOCABULARY TOKENS
python run.py write WORD...      let the untrained model go on"""

def parameters(layers: int, width: int, heads: int, kv_heads: int, wide: int, vocabulary: int) -> int:
    head = width // heads
    per_layer = 2 * width * width + 2 * width * kv_heads * head + 3 * width * wide
    return layers * per_layer + 2 * vocabulary * width

def main(argv: list[str]) -> int:
    try:
        match argv:
            case ["size", *numbers] if len(numbers) == 7:
                layers, width, heads, kv_heads, wide, vocabulary, tokens = map(int, numbers)
                n = parameters(layers, width, heads, kv_heads, wide, vocabulary)
                print(f"{n / 1e9:.2f} billion numbers")
                print(f"{n * 2 / 1e9:.1f} GB for the weights with 16 bits, {n / 2 / 1e9:.1f} GB with 4 bits")
                print(f"{cache_bytes(layers, kv_heads, width // heads, tokens) / 1e9:.2f} GB of memory for each text of {tokens} tokens")
            case ["write", *words] if words:
                names = sorted(set(VEC) | set(words))
                model = TinyGPT(len(names), 16, 2, 2, random.Random(1))
                print(*(names[i] for i in model.write([names.index(w) for w in words], 8)))
            case _:
                print(USAGE)
                return 2
    except (ValueError, ZeroDivisionError) as e:
        print(f"Error: {e}")
        return 1
    return 0
```

## What you have built

A complete transformer, and a calculator that agrees with the published size of a real model. From now on, "32 layers, 8 KV heads" is not a riddle but a plan you have built yourself.

One idea carried this whole project: compare a query with many keys, and see which match. The next project, **Vector database**, does this with millions of keys, where comparing them all is no longer possible.
