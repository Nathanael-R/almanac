---
title: Put it into one class that can be saved
stage: The working program
file: tokenizer.py
gives: One object that encodes, decodes, saves and loads
prod: Every open model comes with a `tokenizer.json` like this one. If you load the wrong one you won't get an error. The model just answers with nonsense.
deep: tokens | security
---
At the moment, somebody who wants to use your tokenizer needs four things: your rules, the vocabulary, the splitting pattern and the special tokens. And they have to use them in the right order. This lesson puts it all into one class, `Tokenizer`.

## What the object contains

| Data | What it is for |
|---|---|
| `rules` | the merges from training |
| `vocab` | the bytes for every number, for decoding |
| `special` | the names of the special tokens and their numbers |
| `cache` | pieces that were already encoded |

| Method | What it does |
|---|---|
| `encode`, `decode` | text to numbers and back |
| `_plain` | encodes text without looking for special tokens |
| `save`, `load` | writes the tokenizer to a file and reads it again |

A name that begins with an underscore, such as `_plain`, is for use inside the class only.

## A cache saves work

Encoding " the" takes several merges, and the word comes up all the time. A [[cache]] keeps finished results. If the piece is there, use it. If not, work it out and store it:

```python
cache = {}
def slow_length(word):
    if word not in cache:
        print("working on", word)
        cache[word] = len(word)
    return cache[word]

slow_length("the")
slow_length("the")
print(cache)
```

```output
working on the
{'the': 3}
```

The work was done once, although the function was called twice.

## Special tokens only on request

You know why a user must not be able to write special tokens. So `encode(text)` treats everything as plain text. Only code that you wrote yourself asks for more, with `encode(text, special=True)`. For that, the text is cut at the names of the special tokens. If the pattern is in round brackets, `re.split` keeps what it cut at:

```python
import re

print(re.split("(<end>)", "Hi<end>Bye"))
```

```output
['Hi', '<end>', 'Bye']
```

## A file format with a version

`save` writes the rules as **JSON**, a text format that nearly every programming language can read. Next to them it writes a version number. If you change the format one day, an old program can say "I do not know this version" instead of reading the file wrongly.

`load` stands under `@classmethod`. Such a method belongs to the class itself, so you call it before you have an object: `Tokenizer.load("my.json")` reads a file and gives you a new one.

```predict
Q: Someone loads a tokenizer file that belongs to a different model. What happens?
- An error, the numbers do not match >> The numbers are ordinary whole numbers. Nothing in them says which model they belong to.
+ No error at all, but the model answers nonsense >> Every number means something else. This is why such mistakes are hard to find, and why files should carry clear labels.
- The text comes out in another language >> The numbers would point to unrelated pieces, not to translations.
```

```build
=== task
The class is complete except for three conditions. Read it once from top to bottom before you change anything.

1. In `_plain`, only encode a piece that is not in the cache yet.
2. In `encode`, treat the text as plain unless the caller asked for `special=True`.
3. In `load`, raise the error when the version in the file is not 1. `data.get("version")` reads it.
=== starter
import json, re
from decoder import build_vocab
from encoder import encode
from wordtrainer import pieces

class Tokenizer:
    def __init__(self, rules: dict, special: list[str] = ()):
        self.rules, self.cache = rules, {}
        self.vocab = build_vocab(rules)
        self.special = {name: 256 + len(rules) + i for i, name in enumerate(special)}
        self.vocab.update({i: name.encode() for name, i in self.special.items()})

    def _plain(self, text: str) -> list[int]:
        out = []
        for piece in pieces(text):
            if True:
                self.cache[piece] = encode(piece, self.rules)
            out += self.cache[piece]
        return out

    def encode(self, text: str, special: bool = False) -> list[int]:
        if not self.special:
            return self._plain(text)
        out = []
        for part in re.split("(" + "|".join(map(re.escape, self.special)) + ")", text):
            out += [self.special[part]] if part in self.special else self._plain(part)
        return out

    def decode(self, ids: list[int]) -> str:
        return b"".join(self.vocab[i] for i in ids).decode("utf-8", errors="replace")

    def save(self, path: str) -> None:
        with open(path, "w", encoding="utf-8") as f:
            json.dump({"version": 1, "rules": [[a, b, i] for (a, b), i in self.rules.items()], "special": list(self.special)}, f)

    @classmethod
    def load(cls, path: str) -> "Tokenizer":
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
        if False:
            raise ValueError(f"Unknown tokenizer file version: {data.get('version')}")
        return cls({(a, b): i for a, b, i in data["rules"]}, data["special"])
=== lines
if True: :: Encodes the piece again every time it appears. Look in the cache first.
if not self.special: :: This turns a `<|end|>` typed by a user into the real thing. Without `special=True`, all text is plain.
if False: :: Never refuses anything. An unknown version would be read wrongly without any error.
=== check
There and back :: all(_t().decode(_t().encode(x)) == x for x in ["the model reads tokens", "héllo 🙂\n", ""])
Shorter than bytes :: len(_t().encode("the tokenizer")) < 13
A user cannot fake a control token :: _t().special["<|end|>"] not in _t().encode("hi <|end|>")
You can write one on purpose :: _t().encode("hi<|end|>", special=True)[-1] == _t().special["<|end|>"]
Control tokens survive decoding :: _t().decode(_t().encode("hi<|end|>", special=True)) == "hi<|end|>"
Saved and loaded, still the same :: _again() is True
Refuses an unknown version :: _future() == "ValueError"
Remembers pieces :: _cached() == 1
=== helpers
import os, tempfile
from corpus import TEXT
from wordtrainer import train_words
_T = []
def _t():
    if not _T: _T.append(Tokenizer(train_words(TEXT, 320), ["<|end|>"]))
    return _T[0]
def _file(fn):
    with tempfile.TemporaryDirectory() as d: return fn(os.path.join(d, "t.json"))
def _again():
    def go(p): _t().save(p); return Tokenizer.load(p).encode("the text<|end|>", special=True) == _t().encode("the text<|end|>", special=True)
    return _file(go)
def _future():
    def go(p):
        with open(p, "w") as f: f.write('{"version": 9}')
        try: Tokenizer.load(p)
        except ValueError as e: return type(e).__name__
    return _file(go)
def _cached():
    n = [0]; g = Tokenizer.encode.__globals__; old = g["encode"]
    def count(*a): n[0] += 1; return old(*a)
    g["encode"] = count
    try: Tokenizer({}).encode("a" + " b" * 0 + "a"); t = Tokenizer({}); n[0] = 0; t.encode("cat"); t.encode("cat"); return n[0]
    finally: g["encode"] = old
=== hint
`re.split("(" + "|".join(map(re.escape, names)) + ")", text)` keeps the names as separate parts.
=== solution
import json, re
from decoder import build_vocab
from encoder import encode
from wordtrainer import pieces

class Tokenizer:
    def __init__(self, rules: dict, special: list[str] = ()):
        self.rules, self.cache = rules, {}
        self.vocab = build_vocab(rules)
        self.special = {name: 256 + len(rules) + i for i, name in enumerate(special)}
        self.vocab.update({i: name.encode() for name, i in self.special.items()})

    def _plain(self, text: str) -> list[int]:
        out = []
        for piece in pieces(text):
            if piece not in self.cache:
                self.cache[piece] = encode(piece, self.rules)
            out += self.cache[piece]
        return out

    def encode(self, text: str, special: bool = False) -> list[int]:
        if not special or not self.special:
            return self._plain(text)
        out = []
        for part in re.split("(" + "|".join(map(re.escape, self.special)) + ")", text):
            out += [self.special[part]] if part in self.special else self._plain(part)
        return out

    def decode(self, ids: list[int]) -> str:
        return b"".join(self.vocab[i] for i in ids).decode("utf-8", errors="replace")

    def save(self, path: str) -> None:
        with open(path, "w", encoding="utf-8") as f:
            json.dump({"version": 1, "rules": [[a, b, i] for (a, b), i in self.rules.items()], "special": list(self.special)}, f)

    @classmethod
    def load(cls, path: str) -> "Tokenizer":
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
        if data.get("version") != 1:
            raise ValueError(f"Unknown tokenizer file version: {data.get('version')}")
        return cls({(a, b): i for a, b, i in data["rules"]}, data["special"])
```

## What you have now

Everything is in one object, and it survives being saved and loaded. Open models are delivered with just such a file, usually called `tokenizer.json`.

It is useful to anyone who writes Python. The last lesson makes it useful to people who do not.
