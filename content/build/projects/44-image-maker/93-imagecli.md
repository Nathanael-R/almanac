---
title: From words to a picture you can make again
stage: The working program
file: cli.py
gives: A command that makes, repeats and explains pictures
prod: On a website you wouldn't make people wait for the picture to finish. You'd give them a job ID and show the result a few seconds later. The rest stays the same: check the prompt, save the settings in the file, and mark it as AI-made.
deep: image-generation#In a product | architecture
---
The parts work. A product also needs an answer to three practical questions: what does the program refuse, how was a picture made, and can it be made again?

| Command | Does |
|---|---|
| `make a box 7` | draws a box with the seed 7 and saves it |
| `recipe box-7.png` | shows how this picture was made |
| `again box-7.png new.png` | makes exactly the same one again |

## Refuse before you calculate

Pictures of passports or banknotes should not be made. The check takes place **before** any computing time is spent. Beware of capitals:

```python
BLOCKED = ["passport", "banknote"]
words = "A Passport photo"
print(any(word in words.split() for word in BLOCKED))
print(any(word in words.lower().split() for word in BLOCKED))
```

```output
False
True
```

`any` is true if at least one of the values is. (A list of words is a weak protection, as you saw with the database. Real products also check the finished picture.)

## Everything belongs in the recipe

The same seed gives the same picture only if **all** settings are the same. If tomorrow somebody changes the standard value for guidance from 2 to 3, every old picture would come out differently. So `again` must not use today's standard values, but those written in the file. Notes in a PNG are texts, so convert them back into numbers:

```python
note = {"seed": "7", "steps": "12", "guidance": "2.0"}
print(int(note["seed"]), int(note["steps"]), float(note["guidance"]))
```

```output
7 12 2.0
```

```predict
Q: You make a picture again with the same seed, steps and guidance, and it is different. What have you probably forgotten to save?
- The time of day >> It has no influence.
+ The version of the model >> Other weights make different guesses. A complete recipe names the exact version of the model as well.
- The name of the file >> It is chosen afterwards.
```

```build
=== task
Two lines in `main` are wrong:

1. The check for blocked words should ignore capitals.
2. In `again`, use the guidance and the number of steps from the note, too.
=== starter
from album import kind_of
from guidance import guided
from pngfile import read_notes, to_png

BLOCKED = ["passport", "banknote"]
USAGE = """python run.py make WORDS [SEED]   for example: make a box 7
python run.py recipe FILE         how was this picture made?
python run.py again FILE NEW      make exactly the same one"""

def write(path: str, words: str, seed: int, guidance: float = 2.0, steps: int = 12) -> None:
    picture = guided(kind_of(words), seed, guidance, steps)
    notes = {"made-by": "AI, image maker 1.0", "words": words, "seed": str(seed), "steps": str(steps), "guidance": str(guidance)}
    with open(path, "wb") as f:
        f.write(to_png(picture, notes))

def load_notes(path: str) -> dict[str, str]:
    with open(path, "rb") as f:
        return read_notes(f.read())

def main(argv: list[str]) -> int:
    try:
        match argv:
            case ["make", *rest] if rest:
                seed = int(rest.pop()) if rest[-1].isdigit() else 1
                words = " ".join(rest)
                if any(word in words.split() for word in BLOCKED):
                    raise ValueError("This program does not make documents or money.")
                if not kind_of(words):
                    raise ValueError("I can only draw a box, a cross, stripes or a corner.")
                write(f"{kind_of(words)}-{seed}.png", words, seed)
                print(f"Wrote {kind_of(words)}-{seed}.png")
            case ["recipe", path]:
                for key, text in load_notes(path).items():
                    print(f"{key}: {text}")
            case ["again", path, new]:
                note = load_notes(path)
                kind = kind_of(note["words"])
                picture = guided(kind, int(note["seed"]))
                with open(new, "wb") as f:
                    f.write(to_png(picture, note))
                print(f"Wrote {new}")
            case _:
                print(USAGE)
                return 2
    except (ValueError, KeyError, OSError) as e:
        print(f"Error: {e}")
        return 1
    return 0
=== lines
if any(word in words.split() for word in BLOCKED): :: "Passport" with a capital letter walks past the check.
guided(kind, int(note["seed"])) :: Uses today's settings for yesterday's picture. It looks similar, until somebody changes a default.
=== check
Makes a file :: _go(["make", "a", "box", "7"])[0] == (0, ["box-7.png"])
Writes the recipe into it :: _go(["make", "a", "box", "7"], ["recipe", "box-7.png"])[1][0] == 0 and _notes()["words"] == "a box" and "made-by" in _notes()
Makes exactly the same again :: _same()
Refuses, whatever the letters :: _go(["make", "a", "Passport", "box"])[0] == (1, [])
Does not know everything :: _go(["make", "a", "horse"])[0] == (1, [])
Bad files and usage :: [r[0] for r in _go(["recipe", "nope.png"], [])] == [1, 2]
=== helpers
import contextlib, io, os, tempfile
def _in(f):
    here = os.getcwd()
    with tempfile.TemporaryDirectory() as d:
        os.chdir(d)
        try:
            with contextlib.redirect_stdout(io.StringIO()): return f()
        finally: os.chdir(here)
def _go(*calls): return _in(lambda: [(main(c), sorted(os.listdir("."))) for c in calls])
def _notes(): return _in(lambda: (main(["make", "a", "box", "7"]), read_notes(open("box-7.png", "rb").read()))[1])
def _same():
    def f():
        write("old.png", "a cross", 5, 1.5, 6); main(["again", "old.png", "new.png"])
        return open("old.png", "rb").read() == open("new.png", "rb").read()
    return _in(f)
=== hint
The seed is the last word if it consists of digits: `words[-1].isdigit()`.
=== solution
from album import kind_of
from guidance import guided
from pngfile import read_notes, to_png

BLOCKED = ["passport", "banknote"]
USAGE = """python run.py make WORDS [SEED]   for example: make a box 7
python run.py recipe FILE         how was this picture made?
python run.py again FILE NEW      make exactly the same one"""

def write(path: str, words: str, seed: int, guidance: float = 2.0, steps: int = 12) -> None:
    picture = guided(kind_of(words), seed, guidance, steps)
    notes = {"made-by": "AI, image maker 1.0", "words": words, "seed": str(seed), "steps": str(steps), "guidance": str(guidance)}
    with open(path, "wb") as f:
        f.write(to_png(picture, notes))

def load_notes(path: str) -> dict[str, str]:
    with open(path, "rb") as f:
        return read_notes(f.read())

def main(argv: list[str]) -> int:
    try:
        match argv:
            case ["make", *rest] if rest:
                seed = int(rest.pop()) if rest[-1].isdigit() else 1
                words = " ".join(rest)
                if any(word in words.lower().split() for word in BLOCKED):
                    raise ValueError("This program does not make documents or money.")
                if not kind_of(words):
                    raise ValueError("I can only draw a box, a cross, stripes or a corner.")
                write(f"{kind_of(words)}-{seed}.png", words, seed)
                print(f"Wrote {kind_of(words)}-{seed}.png")
            case ["recipe", path]:
                for key, text in load_notes(path).items():
                    print(f"{key}: {text}")
            case ["again", path, new]:
                note = load_notes(path)
                kind = kind_of(note["words"])
                picture = guided(kind, int(note["seed"]), float(note["guidance"]), int(note["steps"]))
                with open(new, "wb") as f:
                    f.write(to_png(picture, note))
                print(f"Wrote {new}")
            case _:
                print(USAGE)
                return 2
    except (ValueError, KeyError, OSError) as e:
        print(f"Error: {e}")
        return 1
    return 0
```

## What you have built

You have an image generator with all the well-known controls. It says openly that an AI made the picture, and it can make each one again. On a website, you would do the work in the background and show the picture when it is ready. The steps are the same.

You have now built many separate parts of AI systems. The projects that follow are larger. The next one, **Agent harness**, returns to the agent, and makes it reliable enough for daily work.

```work Lea, design lead
"The picture the customer loved is gone, and the tool gives me a different one every time."
- "Keep pressing the button until it comes back." >> There are more seeds than you have years.
+ "Is the file still in the chat? Our recipe is inside: seed, steps, guidance, words. We can make exactly the same one." >> That works as long as the model version is the same, so write that down too.
- "AI is random, that cannot be repeated." >> The random numbers come from a seed. Same seed, same settings, same model: same picture.
```
