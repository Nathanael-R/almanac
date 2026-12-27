---
title: Cut the picture into words
stage: The parts that do the work
file: patches.py
gives: A picture as a sequence, ready for a transformer
prod: This architecture is called a **vision transformer** (ViT), which typically slices images into 14×14 or 16×16 pixel tiles. That explains why tiny text (letters only a few pixels tall) blurs inside a single tile and becomes unreadable to vision models.
deep: multimodal#Images become tokens too
---
Everything inside a transformer expects a one-dimensional sequence of vectors, just like a sentence of words. A photograph, however, is a two-dimensional grid of pixels, and treating every single pixel of a 1,000×1,000 image as its own token would create a million-token sequence that no attention layer could handle.

Vision models bridge that gap with a surprisingly simple move: chop the grid into equal square tiles called [[patch|patches]], read them left-to-right and top-to-bottom like lines on a page, and flatten each tile's brightness values into a single vector. If the image's width or height is not an exact multiple of the tile size, pad the leftover edges with zeros so every tile has the exact same length.

```build
=== task
Cut the picture into tiles of `size` × `size`, row by row from the top left, and flatten each. If width or height does not divide evenly, fill up with 0 on the right and at the bottom.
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
