---
title: Learn from the people who correct it
stage: The working program
file: feedback.py
gives: Every correction makes tomorrow's sorting better, without any training
prod: People call this a [[data-flywheel]]. Users correct mistakes, the corrections improve the sorter, and more people use it. For that to work, correcting has to take one click, and you need to know who made each correction.
deep: datasets | embeddings
---
Your classifier compares a message with examples. So a correction needs no training run. It is simply **one more example**, and it counts from the next message on.

What if two people disagree about the same message? The later word wins, but the file keeps both, with names and times. When quality drops one day, you can see whose examples came in.

```build
=== task
`Examples(path, start, embed)` begins with the `start` pairs and then replays the file. `add(text, label, by)` appends one JSON line and counts at once. The same text, ignoring case and extra spaces, has **one** label: the latest. An unknown label raises `ValueError`. `vectors()` gives `(vector, label)` pairs, and computes each vector only once.
=== starter
import json, os

class Examples:
    def __init__(self, path: str, start: list[tuple[str, str]], embed):
        self.path, self.embed, self.known = path, embed, {}
        self.labels = {label for _, label in start}
        for text, label in start:
            self._keep(text, label)
        if os.path.exists(path):
            with open(path, encoding="utf-8") as f:
                for line in f:
                    row = json.loads(line)
                    self._keep(row["text"], row["label"])

    @staticmethod
    def key(text: str) -> str:
        return text

    def _keep(self, text: str, label: str) -> None:
        self.known.setdefault(self.key(text), (label, self.embed(text)))

    def add(self, text: str, label: str, by: str) -> None:
        if False:
            raise ValueError(f"No team called {label}. There are: {', '.join(sorted(self.labels))}")
        with open(self.path, "a", encoding="utf-8") as f:
            f.write(json.dumps({"text": text, "label": label, "by": by}, ensure_ascii=False) + "\n")
        self._keep(text, label)

    def vectors(self) -> list[tuple[list[float], str]]:
        return [(vector, label) for label, vector in self.known.values()]
=== lines
return text :: "Refund please" and "refund  please" become two examples, maybe with two labels.
if False: :: A typing mistake such as `biling` founds a new team, and messages start to go there.
self.known.setdefault(self.key(text), (label, self.embed(text))) :: Keeps the first label for ever, so corrections of the start examples are ignored.
=== check
Starts with what you give it :: len(_in(lambda e, p: e.vectors())) == 12
A new example counts at once :: _in(lambda e, p: (e.add("where is my parcel", "bug", "ada"), len(e.vectors()))[1]) == 13
The latest label wins :: _latest() == ("access", 12)
Still there after a restart :: _restart() == "access"
A typo is refused, and not stored :: _typo() == ("ValueError", False)
Knows who said it :: '"by": "ada"' in _text()
=== helpers
import tempfile
from tickets import TRAIN, embed
def _in(fn):
    with tempfile.TemporaryDirectory() as d: p = os.path.join(d, "f.jsonl"); return fn(Examples(p, TRAIN, embed), p)
def _latest(): return _in(lambda e, p: (e.add("MY card  was declined", "access", "ada"), (e.known["my card was declined"][0], len(e.vectors())))[1])
def _restart(): return _in(lambda e, p: (e.add("my card was declined", "access", "ada"), Examples(p, TRAIN, embed).known["my card was declined"][0])[1])
def _typo():
    def go(e, p):
        try: e.add("hello", "biling", "ada")
        except ValueError as x: return type(x).__name__, os.path.exists(p)
    return _in(go)
def _text():
    def go(e, p):
        e.add("x y", "bug", "ada")
        with open(p) as f: return f.read()
    return _in(go)
=== hint
Let the constructor and `add` share one small method that puts an example into `known`.
=== solution
import json, os

class Examples:
    def __init__(self, path: str, start: list[tuple[str, str]], embed):
        self.path, self.embed, self.known = path, embed, {}
        self.labels = {label for _, label in start}
        for text, label in start:
            self._keep(text, label)
        if os.path.exists(path):
            with open(path, encoding="utf-8") as f:
                for line in f:
                    row = json.loads(line)
                    self._keep(row["text"], row["label"])

    @staticmethod
    def key(text: str) -> str:
        return " ".join(text.lower().split())

    def _keep(self, text: str, label: str) -> None:
        self.known[self.key(text)] = (label, self.embed(text))

    def add(self, text: str, label: str, by: str) -> None:
        if label not in self.labels:
            raise ValueError(f"No team called {label}. There are: {', '.join(sorted(self.labels))}")
        with open(self.path, "a", encoding="utf-8") as f:
            f.write(json.dumps({"text": text, "label": label, "by": by}, ensure_ascii=False) + "\n")
        self._keep(text, label)

    def vectors(self) -> list[tuple[list[float], str]]:
        return [(vector, label) for label, vector in self.known.values()]
```
