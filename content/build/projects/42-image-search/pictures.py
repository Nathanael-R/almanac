"""Tiny pictures: 8x8 grids of 0..1, and captions. No files needed."""
def picture(kind):
    f = {"sunset": lambda x, y: 1.0 if y < 4 else .2, "stripes": lambda x, y: float(x % 2), "chessboard": lambda x, y: float((x + y) % 2), "night": lambda x, y: 1.0 if (x, y) == (6, 1) else 0.0}[kind]
    return [[f(x, y) for x in range(8)] for y in range(8)]
KINDS = ["sunset", "stripes", "chessboard", "night"]
CAPTIONS = {"sunset": "bright sky over dark ground", "stripes": "vertical stripes", "chessboard": "a chessboard", "night": "one star in a dark sky"}
