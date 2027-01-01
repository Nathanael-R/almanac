---
title: Learn from corrections without training
stage: The working program
file: feedback.py
gives: Every correction makes tomorrow's sorting better
prod: People call this a [[data-flywheel]]. Users correct mistakes, the corrections improve the sorter, and more people use it. For that to work, correcting has to take one click, and you need to know who made each correction.
deep: datasets | embeddings
---
A message about a login problem arrives at the billing team. A colleague moves it to the right place, and the program learns nothing from that. Tomorrow the same mistake happens again.

Your classifier compares messages with examples. So a correction is simply **one more example**. There is no training. It counts from the next message on.

## Keep a record of who said what

The corrections go into a JSON Lines file, as in the chat client: one line for each, only ever added at the end. When the program starts, it reads the file from top to bottom and applies the lines in order. This is called **replaying** the file.

```python
import json

lines = ['{"text": "I cannot pay", "label": "bug", "by": "ada"}',
         '{"text": "i cannot  pay", "label": "billing", "by": "ravi"}']
known = {}
for line in lines:
    row = json.loads(line)
    key = " ".join(row["text"].lower().split())
    known[key] = row["label"]
print(known)
```

```output
{'i cannot pay': 'billing'}
```

Two people disagreed, and the later one won, because assigning to an existing key replaces its value. The file still contains both, with names. If the quality drops one day, you can find out whose examples caused it.

## One key for the same text

Look at the key again. `lower()` ignores capitals, and `" ".join(text.split())` turns several spaces into one. Without that, "I cannot pay" and "i cannot  pay" would be two examples with two different labels, and they would vote against each other.

## Refuse unknown labels

If somebody types `biling`, the program must not found a new team with that name. A label that does not exist is an error, and the message should list the valid ones.

```predict
Q: The file contains two corrections for the same message: first "bug", later "access". What should the program do when it starts?
- Keep the first, it was there earlier >> Then a wrong correction could never be corrected.
+ Use the later one, and leave both in the file >> The newest word counts, and the history stays visible.
- Delete the older line >> Then nobody could see that there was a disagreement, or who was involved.
```

```build
=== task
Three lines in `Examples` are wrong:

1. `key` should ignore capitals and extra spaces.
2. `_keep` should always store the **latest** label. `setdefault` keeps the first one.
3. `add` should refuse a label that is not in `self.labels`.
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

## What you have now

A classifier that improves while people do their normal work. Users correct it, the corrections make it better, and a better tool gets more users. People call this a [[data-flywheel]]. It only works if a correction takes a single click.

The last lesson puts everything together, and gives the program the right to say "I don't know".
