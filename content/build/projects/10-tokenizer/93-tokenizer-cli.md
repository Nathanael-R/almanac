---
title: A tool people can use without reading your code
stage: The working program
file: cli.py
gives: Train, encode, decode and count from the command line
prod: Tools like OpenAI's `tiktoken` and Hugging Face's `tokenizers` expose this exact quartet of commands. Many teams run a tiny token-counting CLI in CI so a silently bloating prompt fails the build before it hits production.
deep: tokens | cost-and-latency
---
A library of clean Python functions is great for you, but useless to a teammate (or a shell script) who just wants to count the tokens in a prompt file without opening your source code. Wrapping your tokenizer in a small command-line tool turns it into something anyone can run in a terminal or wire into a build pipeline.

Good command-line tools follow a simple contract. When someone passes unknown arguments, show a short usage message and return exit code `2`. When a file is missing or unreadable, print a single plain `Error:` line instead of a twenty-line traceback and return `1`. Other scripts rarely parse your output text. They check that exit code to know whether to keep going or stop.

```build
=== task
`main(argv)` knows `train FILE OUT [SIZE]`, `encode MODEL TEXT`, `decode MODEL ID...` and `count MODEL FILE`. It prints the result and returns 0. Unknown or incomplete commands print `USAGE` and return 2. A missing file or bad content prints one line starting with `Error:` and returns 1.
=== starter
from tokenizer import Tokenizer
from wordtrainer import train_words

USAGE = """python run.py train FILE OUT [SIZE]   learn a tokenizer from a text file
python run.py encode MODEL TEXT       text to token ids
python run.py decode MODEL ID...      token ids to text
python run.py count MODEL FILE        how many tokens a file has"""

def read(path: str) -> str:
    with open(path, encoding="utf-8") as f:
        return f.read()

def main(argv: list[str]) -> int:
    try:
        match argv:
            case ["train", source, out, *size] if len(size) < 2:
                t = Tokenizer(train_words(read(source), int(size[0]) if size else 1000), ["<|start|>", "<|end|>"])
                t.save(out)
                print(f"{len(t.vocab)} tokens, saved in {out}")
            case ["encode", model, text]:
                print(*Tokenizer.load(model).encode(text))
            case ["decode", model, *ids] if ids:
                print(Tokenizer.load(model).decode([int(i) for i in ids]))
            case ["count", model, source]:
                text = read(source)
                n = len(Tokenizer.load(model).encode(text))
                print(f"{n} tokens, {len(text) / max(1, n):.1f} letters each")
            case _:
                print(USAGE)
                return 0
    except ZeroDivisionError as e:
        print(f"Error: {e}")
        return 1
    return 0
=== lines
return 0 :: Reports success after doing nothing. A script that calls you would carry on.
except ZeroDivisionError as e: :: A missing file ends in twenty lines of traceback. Name the errors a user can cause.
=== check
Train, then use it :: _run()[0] == [0, 0, 0]
What goes in comes out :: _run()[1] == "the cat"
Counts a file :: _run()[2].startswith("5") or "tokens" in _run()[2]
No command shows the usage :: _say([]) == (2, True)
A missing file is one plain line :: _missing() == (1, True, 1)
=== helpers
import contextlib, io, os, tempfile
from corpus import TEXT
def _do(args):
    b = io.StringIO()
    with contextlib.redirect_stdout(b): code = main(args)
    return code, b.getvalue().strip()
def _run():
    with tempfile.TemporaryDirectory() as d:
        src, m = os.path.join(d, "a.txt"), os.path.join(d, "m.json")
        with open(src, "w") as f: f.write(TEXT)
        a, _ = _do(["train", src, m, "300"]); b, ids = _do(["encode", m, "the cat"]); c, text = _do(["decode", m, *ids.split()]); _, n = _do(["count", m, src])
        return [a, b, c], text, n
def _say(a): c, t = _do(a); return c, t == USAGE.strip()
def _missing(): c, t = _do(["count", "nope.json", "nope.txt"]); return c, t.startswith("Error:"), len(t.split("\n"))
=== hint
`match argv:` with `case ["encode", model, text]:` reads like the usage text itself.
=== solution
from tokenizer import Tokenizer
from wordtrainer import train_words

USAGE = """python run.py train FILE OUT [SIZE]   learn a tokenizer from a text file
python run.py encode MODEL TEXT       text to token ids
python run.py decode MODEL ID...      token ids to text
python run.py count MODEL FILE        how many tokens a file has"""

def read(path: str) -> str:
    with open(path, encoding="utf-8") as f:
        return f.read()

def main(argv: list[str]) -> int:
    try:
        match argv:
            case ["train", source, out, *size] if len(size) < 2:
                t = Tokenizer(train_words(read(source), int(size[0]) if size else 1000), ["<|start|>", "<|end|>"])
                t.save(out)
                print(f"{len(t.vocab)} tokens, saved in {out}")
            case ["encode", model, text]:
                print(*Tokenizer.load(model).encode(text))
            case ["decode", model, *ids] if ids:
                print(Tokenizer.load(model).decode([int(i) for i in ids]))
            case ["count", model, source]:
                text = read(source)
                n = len(Tokenizer.load(model).encode(text))
                print(f"{n} tokens, {len(text) / max(1, n):.1f} letters each")
            case _:
                print(USAGE)
                return 2
    except (OSError, ValueError, KeyError) as e:
        print(f"Error: {e}")
        return 1
    return 0
```
