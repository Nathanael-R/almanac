---
title: Read and write real picture files
stage: The working program
file: imagefile.py
gives: Pictures from disk, whatever their size, ready for a model
prod: Be careful with pictures from people you don't know. A tiny file can claim to be 50,000 by 50,000 pixels and use up all your memory when you open it. Check the size it claims first.
deep: multimodal | security
---
The simplest picture format in the world is PGM: the letters `P2`, the size, the largest value, and then the grey values as plain numbers. Every image program can export it, and you can open it in a text editor.

Models want one fixed size. So the second job is to **resize**: each new pixel is the average of the old pixels it covers.

```build
=== task
`read_pgm(text)` returns rows of numbers from 0 to 1. `#` starts a comment. Raise `ValueError` for another format, for more than 4,000 pixels in one direction, and when the number of values does not match. `write_pgm(image)` is the way back, with 255 levels. `resize(image, size)` returns `size × size` averages.
=== starter
import re

MOST_PIXELS = 4000

def read_pgm(text: str) -> list[list[float]]:
    words = re.sub(r"#[^\n]*", "", text).split()
    if len(words) < 4 or words[0] != "P2":
        raise ValueError("Not a plain PGM picture, it must start with P2")
    w, h, top = (int(x) for x in words[1:4])
    if False:
        raise ValueError(f"The picture claims {w} x {h} pixels, at most {MOST_PIXELS} are allowed")
    values = words[4:]
    if False:
        raise ValueError(f"{w * h} values were promised, {len(values)} came")
    return [[int(v) / top for v in values[y * w:(y + 1) * w]] for y in range(h)]

def write_pgm(image: list[list[float]]) -> str:
    rows = "\n".join(" ".join(str(round(v * 255)) for v in row) for row in image)
    return f"P2\n{len(image[0])} {len(image)}\n255\n{rows}\n"

def resize(image: list[list[float]], size: int) -> list[list[float]]:
    h, w = len(image), len(image[0])

    def average(y, x):
        rows = range(y * h // size, max(y * h // size + 1, (y + 1) * h // size))
        cols = range(x * w // size, max(x * w // size + 1, (x + 1) * w // size))
        cells = [image[r][c] for r in rows for c in cols]
        return cells[0]

    return [[average(y, x) for x in range(size)] for y in range(size)]
=== lines
if False: :: Believes any size. Check it before you do anything with it.
if False: :: A cut-off download becomes a picture with short rows, and something breaks much later.
return cells[0] :: Takes one pixel and ignores the rest. Fine lines disappear or turn into noise.
=== check
There and back :: all(abs(a - b) < 0.01 for k in KINDS for r, s in zip(picture(k), read_pgm(write_pgm(picture(k)))) for a, b in zip(r, s))
Comments are skipped :: read_pgm("P2 # hi 9\n2 1\n10\n0 10") == [[0.0, 1.0]]
Another format is refused :: _try("P6 1 1 255 0") == "ValueError"
A huge claim is refused at once :: _try("P2 99999 99999 255 0") == "ValueError"
A cut-off file is refused :: _try("P2 2 2 255 0 0 0") == "ValueError"
Shrinks by averaging :: resize([[0, 1], [1, 0]], 1) == [[0.5]]
Enlarges too :: resize([[0, 1]], 2) == [[0, 1], [0, 1]]
=== helpers
from pictures import KINDS, picture
def _try(t):
    try: read_pgm(t)
    except ValueError as e: return type(e).__name__
=== hint
New row `y` covers the old rows from `y * h // size` to `(y + 1) * h // size`, and at least one.
=== solution
import re

MOST_PIXELS = 4000

def read_pgm(text: str) -> list[list[float]]:
    words = re.sub(r"#[^\n]*", "", text).split()
    if len(words) < 4 or words[0] != "P2":
        raise ValueError("Not a plain PGM picture, it must start with P2")
    w, h, top = (int(x) for x in words[1:4])
    if not (0 < w <= MOST_PIXELS and 0 < h <= MOST_PIXELS):
        raise ValueError(f"The picture claims {w} x {h} pixels, at most {MOST_PIXELS} are allowed")
    values = words[4:]
    if len(values) != w * h:
        raise ValueError(f"{w * h} values were promised, {len(values)} came")
    return [[int(v) / top for v in values[y * w:(y + 1) * w]] for y in range(h)]

def write_pgm(image: list[list[float]]) -> str:
    rows = "\n".join(" ".join(str(round(v * 255)) for v in row) for row in image)
    return f"P2\n{len(image[0])} {len(image)}\n255\n{rows}\n"

def resize(image: list[list[float]], size: int) -> list[list[float]]:
    h, w = len(image), len(image[0])

    def average(y, x):
        rows = range(y * h // size, max(y * h // size + 1, (y + 1) * h // size))
        cols = range(x * w // size, max(x * w // size + 1, (x + 1) * w // size))
        cells = [image[r][c] for r in rows for c in cols]
        return sum(cells) / len(cells)

    return [[average(y, x) for x in range(size)] for y in range(size)]
```
