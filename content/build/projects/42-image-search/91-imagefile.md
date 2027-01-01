---
title: Read, write and resize picture files
stage: The working program
file: imagefile.py
gives: Pictures from disk, whatever their size, ready for a model
prod: Be careful with pictures from people you don't know. A tiny file can claim to be 50,000 by 50,000 pixels and use up all your memory when you open it. Check the size it claims first.
deep: multimodal | security
---
So far, the pictures came from a Python file. Real ones are on a disk, in many formats and sizes, and some are damaged. In this lesson you read a real format and bring all pictures to the same size.

## The simplest picture format

PGM is a format you can open in a text editor. First `P2`, then width, height and the largest value, and then the brightness of each dot. A `#` starts a comment:

```python
text = "P2 # my picture\n3 2\n255\n0 128 255\n255 128 0\n"
import re

words = re.sub(r"#[^\n]*", "", text).split()
print(words[:4], "->", words[4:])
w, h, top = (int(x) for x in words[1:4])
print([[round(int(v) / top, 1) for v in words[4:][y * w:(y + 1) * w]] for y in range(h)])
```

```output
['P2', '3', '2', '255'] -> ['0', '128', '255', '255', '128', '0']
[[0.0, 0.5, 1.0], [1.0, 0.5, 0.0]]
```

`re.sub` removes everything from a `#` to the end of the line. Dividing by the largest value gives numbers from 0 to 1.

## Do not believe what a file says

A file states its size at the beginning. Anybody can write anything there. A tiny file that claims to be 99,999 × 99,999 dots makes a careless program reserve ten billion places in memory, and it dies. So check the size **before** you do anything with it.

Also check that as many values arrive as were promised. If a download was cut off, some are missing. It is better to notice that now than somewhere else later.

## Average, do not pick

To make a picture smaller, each new dot has to represent several old ones. If you simply pick one of them, fine lines disappear completely, or turn into noise. The average is fairer:

```python
row = [0, 1, 0, 1, 0, 1, 0, 1]
print("picked:  ", [row[i] for i in range(0, 8, 2)])
print("averaged:", [(row[i] + row[i + 1]) / 2 for i in range(0, 8, 2)])
```

```output
picked:   [0, 0, 0, 0]
averaged: [0.5, 0.5, 0.5, 0.5]
```

Picking turns fine stripes into a black area. The average shows a grey one, which is what you see from a distance.

```predict
Q: A file says "2 2" and contains only three values. What should `read_pgm` do?
- Fill in 0 for the missing one >> Then a damaged picture looks like a real one with a black dot.
+ Raise an error that names both numbers >> Four were promised and three came. The person knows at once that the file is incomplete.
- Return the picture with a shorter row >> Then something breaks much later, in a place that has nothing to do with it.
```

```build
=== task
Three lines are wrong:

1. Refuse a picture whose width or height is not between 1 and `MOST_PIXELS`.
2. Refuse a picture if the number of values is not `w * h`.
3. In `resize`, return the **average** of all cells that a new dot covers.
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

## What you have now

Real files, safely read, in any size you need. The habit from this lesson applies to every upload from strangers: check what it claims before you act on it.

All pictures have the same size now. How do you compare two of them?
