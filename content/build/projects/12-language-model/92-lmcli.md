---
title: Train it on a book of your own
stage: The working program
file: cli.py
gives: A language model for any text file, with an honest score
prod: Holding back a test slice before training is the oldest rule in machine learning. Every serious training run reports both training loss and held-out validation loss, because only the second number reflects how the model handles new text.
deep: machine-learning | evaluation
---
Up to now your model has only learned from a tiny built-in sample. Here you turn it into a real command-line tool that can train on any text file you point it at (a favourite novel, old blog posts, or your own notes), save the learned counts to disk, write new sentences on demand, and score how well it predicts text.

The catch is keeping that score honest. If you train on 100% of a book and then ask for the model's perplexity on the exact same words, it will look brilliant simply because it memorised every sentence. Instead, your `train` command holds back the **last tenth** of the file before learning a single word, then scores the finished model on that unseen slice.

```build
=== task
`words_of(text)` makes lower-case words, with `. ! ?` as separate words, all written as `.`. `main` knows `train FILE OUT [ORDER]`, `write MODEL [START...]` and `score MODEL FILE`, with exit codes as in the tokenizer: 2 for usage, 1 for errors. `train` prints the score on the held-out tenth.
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
model = NGram(order).learn(words) :: It has already seen the part you are about to test it on. That is [[data-leakage]], and the score looks wonderful.
w :: `!` and `?` never end a sentence, because `compose` waits for a full stop.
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
