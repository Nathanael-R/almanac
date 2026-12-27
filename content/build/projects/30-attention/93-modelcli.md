---
title: Read a model's card and know what it needs
stage: The working program
file: cli.py
gives: From six numbers on a web page to gigabytes and dollars
prod: Every open model has a `config.json` with these numbers in it. If someone asks whether a model fits on your GPU, you can work it out from that file without downloading 16 GB first.
deep: transformers | self-hosting | inference
---
You know every table in the model, so you can count any model on the internet. The shape of Llama 3 8B: 32 layers, width 4,096, 32 heads, 8 heads for keys and values, feed-forward width 14,336, vocabulary 128,256. Its feed-forward part has three tables instead of two.

```build
=== task
`parameters(layers, width, heads, kv_heads, wide, vocabulary)`: per layer the query and output tables have `width × width` numbers, keys and values `width × kv_heads × (width / heads)` each, and three tables `width × wide`. Add the word table **twice** (in and out). `main` knows `size` with those six numbers plus the text length, and `write WORD...`, which lets your model continue with random weights.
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
