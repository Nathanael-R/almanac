---
title: Words in, picture file out
stage: The working program
file: cli.py
gives: A command that makes, repeats and explains pictures
prod: In a real web product, this CLI turns into an asynchronous queue job so the user gets a job ID right away and the finished image seconds later. Everything else you build here carries straight over: filter blocked prompts, embed the full generation recipe, and tag every file as AI-generated.
deep: image-generation#In a product | architecture
---
The final step is the least glamorous part of an image generator, and the first one a real product team will thank you for. Before spending GPU time on a prompt, your entry point needs a clear safety boundary, refusing requests like `"passport"` or `"banknote"` regardless of capitalization, and turning away shapes the model cannot draw.

Once a picture is generated, it should carry its own paper trail. By writing the prompt, seed, step count, and guidance scale right into the PNG metadata, anyone can run `recipe` weeks later to see how an image was made, or run `again` to recreate it pixel for pixel, even if the program's defaults have changed since then.

```build
=== task
`main` knows `make WORDS [seed]`, `recipe FILE` and `again FILE NEW`. `make` refuses words in `BLOCKED` and kinds it does not know (exit code 1), and writes `<kind>-<seed>.png` with the notes `made-by`, `words`, `seed`, `steps`, `guidance`. `again` reads the recipe and writes the same picture to a new file. Missing or damaged files give one sentence and 1. Usage gives 2.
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

```work Lea, design lead
"The picture the customer loved is gone, and the tool gives me a different one every time."
- "Keep pressing the button until it comes back." >> There are more seeds than you have years.
+ "Is the file still in the chat? Our recipe is inside: seed, steps, guidance, words. We can make exactly the same one." >> That works as long as the model version is the same, so write that down too.
- "AI is random, that cannot be repeated." >> The random numbers come from a seed. Same seed, same settings, same model: same picture.
```
