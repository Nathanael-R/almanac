---
title: Turn it into a command-line tool
stage: The working program
file: cli.py
gives: Train, encode, decode and count from the command line
prod: `tiktoken` and Hugging Face's `tokenizers` give you the same four commands. Some teams also count prompt tokens in CI, so they notice when a prompt has quietly doubled in size.
deep: tokens | cost-and-latency
---
A colleague wants to know how many tokens a prompt file has. They should not have to read your code for that. So you give the tokenizer commands, as you did with the help desk:

| Command | What it does |
|---|---|
| `train FILE OUT [SIZE]` | learns a tokenizer from a text file |
| `encode MODEL TEXT` | turns text into token numbers |
| `decode MODEL ID...` | turns numbers into text |
| `count MODEL FILE` | counts the tokens of a file |

Square brackets mean that a part is optional, and three dots mean that it can be repeated.

## Choosing a command with match

In the help desk you used several `if` lines. With `match`, you describe the shape of the list you expect, and Python fills in the names:

```python
def tell(argv):
    match argv:
        case ["add", a, b]:
            return int(a) + int(b)
        case ["join", *words] if words:
            return "-".join(words)
        case _:
            return "usage: add A B | join WORD..."

print(tell(["add", "2", "3"]))
print(tell(["join", "x", "y", "z"]))
print(tell(["add", "2"]))
```

```output
5
x-y-z
usage: add A B | join WORD...
```

- `["add", a, b]` fits a list of three with "add" in front.
- `*words` collects any number of items, and `if words` requires at least one.
- `_` fits everything, so it stands last and catches what nothing else did.

## The number at the end

`main` returns a number, the **exit code**. Other programs do not read your messages, they look at this number:

- `0`: it worked.
- `1`: the command was fine, but something failed, for example a missing file.
- `2`: the command itself was wrong, so the usage is shown.

For the second case, catch the errors that a **user** can cause and print a single line. You can name several in brackets:

```python
for text in ["12", "twelve"]:
    try:
        print(int(text))
    except (ValueError, OSError) as e:
        print(f"Error: {e}")
```

```output
12
Error: invalid literal for int() with base 10: 'twelve'
```

`OSError` covers problems with files. An error you did not expect still appears in full, and that is good, because then the mistake is in your code.

```predict
Q: A script runs your tool every night and stops if the exit code is not 0. Your tool returns 0 for an unknown command. What happens after someone mistypes `cuont`?
- The script stops and reports the mistake >> It only looks at the number, and 0 means that everything went well.
+ The script carries on as if the tokens had been counted >> Nobody notices until someone misses the numbers. A wrong success is worse than a failure.
- Python corrects the spelling >> It does not know your commands.
```

```build
=== task
Two lines are wrong:

1. An unknown or incomplete command prints the usage, but reports success. Return the right number.
2. A missing file or bad content should print one line that starts with `Error:`. Catch `OSError`, `ValueError` and `KeyError`.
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

## What you have built

A real tokenizer. It learns from text, handles every language, keeps users from faking control tokens, and can be used by people who never open its code. Try it on your own files, and compare `count` for the same text in two languages.

You now know what a language model reads. The next project shows what it does with it: **A tiny language model** learns which token usually comes next, and writes its own text.
