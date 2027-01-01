---
title: Patches: cut the picture into words
stage: The parts that do the work
file: patches.py
gives: A picture as a sequence, ready for a transformer
prod: This design is a **vision transformer**, or ViT. The tiles are usually 14×14 or 16×16 pixels. Very small text gets lost because a few letters end up squashed into one tile.
deep: multimodal#Images become tokens too
---
A language model reads a sequence of tokens, one after another. A picture is not a sequence. It is a grid of dots, called **pixels**. How can the same model work with both?

The answer is surprisingly simple. You cut the picture into small square tiles, called [[patch|patches]], and read them like the words on a page: from left to right, and from top to bottom. Each tile becomes one "word".

## A picture is a list of rows

Each number says how bright a dot is, from 0 for black to 1 for white:

```python
from pictures import picture

for row in picture("sunset"):
    print(row)
print("row 0, column 5:", picture("sunset")[0][5])
```

```output
[1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0]
[1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0]
[1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0]
[1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0]
[0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2]
[0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2]
[0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2]
[0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2]
row 0, column 5: 1.0
```

Note the order: `image[y][x]`, so **first the row, then the column**. If you swap them, the picture is mirrored, and it looks nearly right. That is the classic mistake with images.

## Cut out one tile

A tile is described by its top left corner and its size. Its numbers are written into one flat list, row by row:

```python
image = [[1, 2, 3, 4],
         [5, 6, 7, 8]]
top, left, size = 0, 2, 2
print([image[y][x] for y in range(top, top + size) for x in range(left, left + size)])
```

```output
[3, 4, 7, 8]
```

For all tiles, the corners go through the picture in steps of `size`:

```python
print([(top, left) for top in range(0, 4, 2) for left in range(0, 4, 2)])
```

```output
[(0, 0), (0, 2), (2, 0), (2, 2)]
```

## What if it does not fit?

A picture that is 5 dots wide cannot be cut into tiles of 2. The last tile would reach beyond the edge. Since all tiles need the same length, you fill the missing places with 0. This is called **padding**.

```predict
Q: Why are tiles used, and not single pixels as tokens?
- Pixels have no meaning >> The model could learn from pixels too. The problem is something else.
+ A photo has millions of pixels, and attention compares each token with all others >> With tiles of 16 × 16 there are 256 times fewer tokens. Only this makes it affordable.
- Tiles are sharper >> They contain exactly the same dots.
```

```build
=== task
`patches(image, size)` returns only the first tile, and not even as a flat list.

1. Go through all corners, from the top left, row by row.
2. Write the numbers of each tile into a flat list.
3. Outside the picture, use 0: `image[y][x] if y < height and x < width else 0`.
=== starter
def patches(image: list[list[float]], size: int) -> list[list[float]]:
    height, width = len(image), len(image[0])
    return [row[:size] for row in image[:size]]
=== lines
height, width = :: Rows first, then columns: `image[y][x]`. Swapping them gives a mirrored picture that looks almost right. It is the classic bug with images.
return [row[:size] :: This is only the first tile, not flattened. Two loops over the tile corners: `range(0, height, size)` and `range(0, width, size)`. Reading beyond the edge must give 0, which is called **padding**.
=== check
Four tiles :: patches([[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16]], 2) == [[1, 2, 5, 6], [3, 4, 7, 8], [9, 10, 13, 14], [11, 12, 15, 16]]
Pads the edge :: patches([[1, 2, 3]], 2) == [[1, 2, 0, 0], [3, 0, 0, 0]]
An 8x8 picture gives four 4x4 tiles :: [len(p) for p in patches(picture("sunset"), 4)] == [16] * 4
=== helpers
from pictures import picture
=== hint
`image[y][x] if y < height and x < width else 0` inside a list comprehension over `y` and `x` of one tile.
=== solution
def patches(image: list[list[float]], size: int) -> list[list[float]]:
    height, width = len(image), len(image[0])
    return [[image[y][x] if y < height and x < width else 0
             for y in range(top, top + size) for x in range(left, left + size)]
            for top in range(0, height, size) for left in range(0, width, size)]
```

## What you have now

A picture as a list of vectors, which a transformer can read like a sentence. This design is called a **vision transformer**. It also explains why models have trouble with tiny print: several letters are squeezed into a single tile.

And since tiles are tokens, they appear on the bill.

```play See the tiles
select kind = sunset, stripes, chessboard, night :: Picture
select size = 2, 4 :: Tile size
===
from patches import patches
from pictures import picture
import view
im = picture(kind); ps = patches(im, int(size))
view.grid(im, range(8), title="The picture")
view.figures([("Tiles", len(ps)), ("Numbers per tile", len(ps[0]))])
view.say(f"Different tiles: {len(set(map(tuple, ps)))}. With a larger tile, details end up inside one “word”.")
```
