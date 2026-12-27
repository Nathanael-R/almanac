---
title: Search a folder of pictures
stage: The working program
file: cli.py
gives: A picture search for any folder, and the price before you send one to a model
prod: Computing an image embedding takes orders of magnitude longer than comparing two vectors. Production galleries store each picture's embedding beside it and recompute only when the file contents (or the embedding model) change.
deep: multimodal | cost-and-latency
---
You now have patch extraction, similarity search, duplicate detection, and image token pricing all working in separate modules. This final command-line tool pulls them into a practical folder utility: generate a demo folder of pictures, find images that look like a given query file, hunt down near-duplicate twins, or check how many vision tokens a photo's dimensions will cost before uploading it.

Real folders on disk are messy, and one corrupt image file should never crash a search over five hundred healthy ones. At the same time, silently swallowing the error is just as dangerous: if an invoice scan failed to load, the user must see its filename printed in a `Could not read:` warning rather than assuming it was not a match.

```build
=== task
`open_gallery(folder)` returns `(gallery, broken)`, where `broken` lists the names of `.pgm` files that cannot be read. `main` knows `demo FOLDER`, `like FOLDER FILE`, `twins FOLDER` and `cost WIDTH HEIGHT`, which prints the tokens a model would count. Codes as always: 0, 1 for errors, 2 for usage.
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
