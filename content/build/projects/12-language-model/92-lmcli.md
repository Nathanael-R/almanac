---
title: Train it on your own text, and score it honestly
stage: The working program
file: cli.py
gives: A language model for any text file, with an honest score
prod: Put some text aside before you train, and don't let the model see it. Training runs report a loss for both parts, and the one on the held-back text tells you how the model will do on something new.
deep: machine-learning | evaluation
---
The built-in sample has about 80 words. With a whole book the model becomes much more fun. This lesson adds the commands `train`, `write` and `score`, in the same style as your tokenizer.

## Keep some text aside

Suppose you train on a complete book and then measure the perplexity on the same book. The result will be excellent and worthless, because the model has already seen every sentence. A mistake of this kind is called [[data-leakage]].

So you split the text **before** training. The first nine tenths are for learning, and the last tenth is only for measuring:

```python
words = list(range(20))
cut = len(words) * 9 // 10
print(cut)
print(words[:cut][-3:], words[cut:])
```

```output
18
[15, 16, 17] [18, 19]
```

`//` divides and rounds down to a whole number.

## Preparing the text

The model needs words, and it has to know where a sentence ends. `words_of` makes all the letters small. It keeps `.`, `!` and `?` as words of their own, and turns all three into a full stop. The loop that writes is waiting for exactly this sign.

A short form of `if` and `else` fits into one line and gives a value:

```python
print(["." if w in ".!?" else w for w in ["hi", "!", "ok", "?"]])
```

```output
['hi', '.', 'ok', '.']
```

## Saving the model

JSON does not allow tuples as keys, but your contexts are tuples. So the file holds a **list of pairs**, context and counts, and `load_model` builds the dictionary from it again:

```python
import json

counts = {("on", "the"): {"mat": 2}}
text = json.dumps([[list(k), v] for k, v in counts.items()])
print(text)
print({tuple(k): v for k, v in json.loads(text)})
```

```output
[[["on", "the"], {"mat": 2}]]
{('on', 'the'): {'mat': 2}}
```

```predict
Q: Model A reports a perplexity of 5 on its own training text. Model B reports 60 on text it has never seen. Which is better?
- A, 5 is lower >> The two numbers measure different things, so you cannot compare them.
+ You cannot tell >> Measure both on the same unseen text. A may simply have learned its book by heart.
- B, since it was measured honestly >> The measurement is honest, but that alone does not make the model better.
```

```build
=== task
Two lines are wrong:

1. In `words_of`, turn `.`, `!` and `?` all into `.`
2. In the `train` command, learn only from the words before `cut`. The score is computed on the rest.
=== starter
import json, random, re
from collections import Counter
from backoff import NGram

USAGE = """python run.py train FILE OUT [ORDER]   learn from a text file
python run.py write MODEL [START...]   write a sentence
python run.py score MODEL FILE         perplexity, lower is better"""

def words_of(text: str) -> list[str]:
    return [w for w in re.findall(r"[^\W_]+(?:'[^\W_]+)?|[.!?]", text.lower())]

def save_model(model: NGram, path: str) -> None:
    with open(path, "w", encoding="utf-8") as f:
        json.dump({"order": model.order, "counts": [[list(k), v] for k, v in model.counts.items()]}, f)

def load_model(path: str) -> NGram:
    with open(path, encoding="utf-8") as f:
        data = json.load(f)
    model = NGram(data["order"])
    model.counts.update({tuple(k): Counter(v) for k, v in data["counts"]})
    return model

def main(argv: list[str]) -> int:
    try:
        match argv:
            case ["train", source, out, *rest] if len(rest) < 2:
                with open(source, encoding="utf-8") as f:
                    words = words_of(f.read())
                order, cut = int(rest[0]) if rest else 3, len(words) * 9 // 10
                model = NGram(order).learn(words)
                save_model(model, out)
                print(f"Learned from {cut} words. Score on the {len(words) - cut} words it never saw: {model.score(words[cut:]):.1f}")
            case ["write", path, *start]:
                print(load_model(path).compose([w.lower() for w in start], 40, 0.8, 0.9, random.Random()))
            case ["score", path, source]:
                with open(source, encoding="utf-8") as f:
                    print(f"{load_model(path).score(words_of(f.read())):.1f}")
            case _:
                print(USAGE)
                return 2
    except (OSError, ValueError, KeyError) as e:
        print(f"Error: {e}")
        return 1
    return 0
=== lines
model = NGram(order).learn(words) :: It has already seen the part you are about to test it on, so the score looks wonderful and means nothing.
w :: `!` and `?` never end a sentence this way, because `compose` waits for a full stop.
=== check
Sentences end in one way :: words_of("Hi there! OK?") == ["hi", "there", ".", "ok", "."]
Train, write and score :: _run()[0] == [0, 0, 0]
The score is on unseen text :: _honest() > 50
Writes from your start :: _run()[1].startswith("the cat")
Usage and errors :: _codes() == [2, 1]
=== helpers
import contextlib, io, os, tempfile, re as _re
from corpus import TEXT
def _do(a):
    b = io.StringIO()
    with contextlib.redirect_stdout(b): c = main(a)
    return c, b.getvalue().strip()
def _with(text, fn):
    with tempfile.TemporaryDirectory() as d:
        s, m = os.path.join(d, "a.txt"), os.path.join(d, "m.json")
        with open(s, "w") as f: f.write(text)
        return fn(s, m)
def _run():
    def go(s, m): a, _ = _do(["train", s, m, "3"]); b, t = _do(["write", m, "the", "cat"]); c, _ = _do(["score", m, s]); return [a, b, c], t
    return _with(TEXT, go)
def _honest(): return _with("a b . " * 45 + "x y z q w e r t u i o p s d f g h j k l v n m c xx yy zz qq", lambda s, m: float(_re.findall(r"[\d.]+", _do(["train", s, m])[1])[-1].rstrip(".")))
def _codes(): return [_do([])[0], _do(["write", "nope.json"])[0]]
=== hint
JSON has no tuples as keys. Save a list of `[context, counts]` pairs and rebuild the dict when loading.
=== solution
import json, random, re
from collections import Counter
from backoff import NGram

USAGE = """python run.py train FILE OUT [ORDER]   learn from a text file
python run.py write MODEL [START...]   write a sentence
python run.py score MODEL FILE         perplexity, lower is better"""

def words_of(text: str) -> list[str]:
    return ["." if w in ".!?" else w for w in re.findall(r"[^\W_]+(?:'[^\W_]+)?|[.!?]", text.lower())]

def save_model(model: NGram, path: str) -> None:
    with open(path, "w", encoding="utf-8") as f:
        json.dump({"order": model.order, "counts": [[list(k), v] for k, v in model.counts.items()]}, f)

def load_model(path: str) -> NGram:
    with open(path, encoding="utf-8") as f:
        data = json.load(f)
    model = NGram(data["order"])
    model.counts.update({tuple(k): Counter(v) for k, v in data["counts"]})
    return model

def main(argv: list[str]) -> int:
    try:
        match argv:
            case ["train", source, out, *rest] if len(rest) < 2:
                with open(source, encoding="utf-8") as f:
                    words = words_of(f.read())
                order, cut = int(rest[0]) if rest else 3, len(words) * 9 // 10
                model = NGram(order).learn(words[:cut])
                save_model(model, out)
                print(f"Learned from {cut} words. Score on the {len(words) - cut} words it never saw: {model.score(words[cut:]):.1f}")
            case ["write", path, *start]:
                print(load_model(path).compose([w.lower() for w in start], 40, 0.8, 0.9, random.Random()))
            case ["score", path, source]:
                with open(source, encoding="utf-8") as f:
                    print(f"{load_model(path).score(words_of(f.read())):.1f}")
            case _:
                print(USAGE)
                return 2
    except (OSError, ValueError, KeyError) as e:
        print(f"Error: {e}")
        return 1
    return 0
```

## What you have built

A language model you can train on any text, with a score you can defend. You also know what happens in a chatbot between the prediction and the text on the screen, and what its settings change.

What is missing is a better way to learn than counting. In **A neural network that learns**, the next project, you build the method that all modern models are trained with.
