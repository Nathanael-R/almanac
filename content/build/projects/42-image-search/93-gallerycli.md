---
title: Search a whole folder of pictures
stage: The working program
file: cli.py
gives: A picture search for any folder, and the price before you send one to a model
prod: Making an embedding from a picture takes far longer than comparing two of them. So save it next to the picture, and only make it again if the picture or the model changes.
deep: multimodal | cost-and-latency
---
A real folder with 500 pictures contains at least one that is damaged. Perhaps a download was cut off, or somebody renamed a text file. Your program must cope with that, and there are two bad ways and one good one.

## Stop, stay silent, or report

- **Stop.** One bad file, and 499 good ones cannot be searched.
- **Stay silent.** Skip it without a word. Then somebody searches for an invoice, does not find it, and believes that it does not exist.
- **Report.** Skip it, remember its name, and tell the user at the end.

```python
def read(text):
    if not text.startswith("P2"):
        raise ValueError("not a picture")
    return text

good, broken = [], []
for name, text in {"a.pgm": "P2 ...", "b.pgm": "oops", "c.pgm": "P2 ..."}.items():
    try:
        good.append(read(text))
    except ValueError:
        broken.append(name)
print(len(good), "pictures. Could not read:", ", ".join(broken))
```

```output
2 pictures. Could not read: b.pgm
```

## The commands

| Command | Uses |
|---|---|
| `demo FOLDER` | writes some sample pictures, one of them a darker and larger copy |
| `like FOLDER FILE` | `gallery.like` |
| `twins FOLDER` | `gallery.twins` |
| `cost WIDTH HEIGHT` | `image_tokens`, what would a model count? |

At the end, `main` catches errors that come from outside: a folder that does not exist is an `OSError`, and `cost a b` a `ValueError`. Both should become one calm line. `KeyError` is not among them here:

```python
import os

for action in [lambda: os.listdir("no-such-folder"), lambda: int("a")]:
    try:
        action()
    except (OSError, ValueError) as e:
        print(type(e).__name__)
```

```output
FileNotFoundError
ValueError
```

(`FileNotFoundError` is a kind of `OSError`, so it is caught too.)

```predict
Q: Someone starts a search every hour. Turning the pictures into vectors takes five minutes, and the comparison takes a tenth of a second. What do you improve first?
- The comparison >> It is fast already. You would not feel any difference.
+ Save the vectors, and calculate them again only if a picture has changed >> The pictures are nearly all the same as an hour ago. This saves almost the whole five minutes.
- Search less often >> That makes the tool worse, not faster.
```

```build
=== task
Two lines are wrong:

1. In `open_gallery`, remember the name of a file that cannot be read, in `broken`.
2. In `main`, catch `OSError` and `ValueError`.
=== starter
import os
from gallery import Gallery
from imagecost import image_tokens
from imagefile import read_pgm, resize, write_pgm
from pictures import KINDS, picture

USAGE = """python run.py demo FOLDER          write a few sample pictures
python run.py like FOLDER FILE     which pictures look like this one?
python run.py twins FOLDER         find copies
python run.py cost WIDTH HEIGHT    how many tokens a model counts"""

def load_image(path: str) -> list[list[float]]:
    with open(path, encoding="ascii") as f:
        return read_pgm(f.read())

def open_gallery(folder: str) -> tuple[Gallery, list[str]]:
    gallery, broken = Gallery(), []
    for name in sorted(n for n in os.listdir(folder) if n.endswith(".pgm")):
        try:
            gallery.add(name, load_image(os.path.join(folder, name)))
        except ValueError:
            pass
    return gallery, broken

def main(argv: list[str]) -> int:
    try:
        match argv:
            case ["demo", folder]:
                os.makedirs(folder, exist_ok=True)
                samples = {k: picture(k) for k in KINDS}
                samples["sunset-copy"] = resize([[v * 0.95 for v in r] for r in picture("sunset")], 24)
                for name, image in samples.items():
                    with open(os.path.join(folder, f"{name}.pgm"), "w", encoding="ascii") as f:
                        f.write(write_pgm(image))
                print(f"{len(samples)} pictures in {folder}")
            case ["like", folder, path]:
                gallery, broken = open_gallery(folder)
                for name, score in gallery.like(load_image(path), 5):
                    print(f"{name}  {score:.2f}")
                if broken:
                    print(f"Could not read: {', '.join(broken)}")
            case ["twins", folder]:
                gallery, broken = open_gallery(folder)
                for a, b, score in gallery.twins():
                    print(f"{a} = {b}  {score:.3f}")
                if broken:
                    print(f"Could not read: {', '.join(broken)}")
            case ["cost", width, height]:
                print(f"{image_tokens(int(width), int(height))} tokens")
            case _:
                print(USAGE)
                return 2
    except KeyError as e:
        print(f"Error: {e}")
        return 1
    return 0
=== lines
pass :: The picture is missing from every search, and nobody will ever know.
except KeyError as e: :: A folder that does not exist ends in a traceback.
=== check
Demo, then search :: _flow()[0] == [0, 0, 0] and _flow()[1].startswith("sunset")
Finds the planted copy :: "sunset-copy.pgm" in _flow()[2]
Names a broken file :: _broken() == ["bad.pgm"]
Prints the price :: "1366" in _do(["cost", "1024", "1000"])[1]
Codes :: [_do([])[0], _do(["twins", "no-such-folder"])[0], _do(["cost", "a", "b"])[0]] == [2, 1, 1]
=== helpers
import contextlib, io, tempfile
def _do(a):
    b = io.StringIO()
    with contextlib.redirect_stdout(b): c = main(a)
    return c, b.getvalue()
def _flow():
    with tempfile.TemporaryDirectory() as d:
        a, _ = _do(["demo", d]); b, t = _do(["like", d, os.path.join(d, "sunset.pgm")]); c, u = _do(["twins", d]); return [a, b, c], t, u
def _broken():
    with tempfile.TemporaryDirectory() as d:
        _do(["demo", d])
        with open(os.path.join(d, "bad.pgm"), "w") as f: f.write("P2 9")
        return open_gallery(d)[1]
=== hint
`image_tokens(width, height)` from `imagecost.py` gives the price.
=== solution
import os
from gallery import Gallery
from imagecost import image_tokens
from imagefile import read_pgm, resize, write_pgm
from pictures import KINDS, picture

USAGE = """python run.py demo FOLDER          write a few sample pictures
python run.py like FOLDER FILE     which pictures look like this one?
python run.py twins FOLDER         find copies
python run.py cost WIDTH HEIGHT    how many tokens a model counts"""

def load_image(path: str) -> list[list[float]]:
    with open(path, encoding="ascii") as f:
        return read_pgm(f.read())

def open_gallery(folder: str) -> tuple[Gallery, list[str]]:
    gallery, broken = Gallery(), []
    for name in sorted(n for n in os.listdir(folder) if n.endswith(".pgm")):
        try:
            gallery.add(name, load_image(os.path.join(folder, name)))
        except ValueError:
            broken.append(name)
    return gallery, broken

def main(argv: list[str]) -> int:
    try:
        match argv:
            case ["demo", folder]:
                os.makedirs(folder, exist_ok=True)
                samples = {k: picture(k) for k in KINDS}
                samples["sunset-copy"] = resize([[v * 0.95 for v in r] for r in picture("sunset")], 24)
                for name, image in samples.items():
                    with open(os.path.join(folder, f"{name}.pgm"), "w", encoding="ascii") as f:
                        f.write(write_pgm(image))
                print(f"{len(samples)} pictures in {folder}")
            case ["like", folder, path]:
                gallery, broken = open_gallery(folder)
                for name, score in gallery.like(load_image(path), 5):
                    print(f"{name}  {score:.2f}")
                if broken:
                    print(f"Could not read: {', '.join(broken)}")
            case ["twins", folder]:
                gallery, broken = open_gallery(folder)
                for a, b, score in gallery.twins():
                    print(f"{a} = {b}  {score:.3f}")
                if broken:
                    print(f"Could not read: {', '.join(broken)}")
            case ["cost", width, height]:
                print(f"{image_tokens(int(width), int(height))} tokens")
            case _:
                print(USAGE)
                return 2
    except (OSError, ValueError) as e:
        print(f"Error: {e}")
        return 1
    return 0
```

## What you have built

A picture search for any folder, which finds copies and speaks openly about files it could not read. And you know what happens inside the large models: tiles instead of words, and one common map for text and images.

You have learned how a model **reads** pictures. The next project, **Image maker**, goes the other way, and it starts with something unexpected: pure noise.
