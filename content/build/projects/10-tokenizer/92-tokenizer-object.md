---
title: One tokenizer you can save and hand to others
stage: The working program
file: tokenizer.py
gives: Train once, use anywhere, and nobody can fake a control token
prod: This is the file `tokenizer.json` that comes with every open model. Model and tokenizer belong together. With the wrong tokenizer the model answers with noise, and nothing raises an error.
deep: tokens | security
---
Now all parts become one object with four things: rules, vocabulary, [[special-token]]s and a [[cache]].

Special tokens carry power. `<|end|>` tells the model that a message is over. If a user types those letters into a chat, they must stay **ordinary letters**. Otherwise a stranger can end your system prompt and write their own.

```build
=== task
`encode(text)` treats everything as plain text. Only `encode(text, special=True)` turns the names of special tokens into their ids. Pieces already seen come from the cache. `save` writes one JSON file with a version number. `load` refuses a version it does not know.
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
if not self.special: :: Turns `<\\|end\\|>` typed by a user into the real thing. Only text you wrote yourself may contain control tokens.
if True: :: Cuts "the" again every time it appears. Look in the cache first.
if False: :: Reads a file from the future and guesses. Wrong tokens raise no error, so check here.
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
