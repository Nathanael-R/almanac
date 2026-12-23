"""The training pictures: 8x8 dots from -1 (dark) to 1 (light), several of each kind."""
import random
SIZE = 8
def _draw(test): return [1.0 if test(i % SIZE, i // SIZE) else -1.0 for i in range(SIZE * SIZE)]
def _album():
    out = {"box": [], "cross": [], "stripes": [], "corner": []}
    for dx in (0, 1, 2):
        for dy in (0, 1, 2):
            out["box"].append(_draw(lambda x, y: dx <= x <= dx + 5 and dy <= y <= dy + 5 and (x in (dx, dx + 5) or y in (dy, dy + 5))))
            out["cross"].append(_draw(lambda x, y: x in (dx + 2, dx + 3) or y in (dy + 2, dy + 3)))
    for w in (1, 2):
        for s in range(w * 2):
            out["stripes"].append(_draw(lambda x, y: (x + s) // w % 2 == 0)); out["stripes"].append(_draw(lambda x, y: (y + s) // w % 2 == 0))
    for n in (4, 5, 6, 7):
        out["corner"].append(_draw(lambda x, y: x + y < n)); out["corner"].append(_draw(lambda x, y: (7 - x) + y < n))
    return out
ALBUM = _album()
EVERYTHING = [p for ps in ALBUM.values() for p in ps]
def static(seed, n=SIZE * SIZE):
    r = random.Random(seed)
    return [r.gauss(0, 1) for _ in range(n)]
def kind_of(words):
    """The words this small model understands. Others give None."""
    return next((k for k in ALBUM if k in words.lower()), None)
def rows(picture, size=SIZE): return [[(v + 1) / 2 for v in picture[i:i + size]] for i in range(0, len(picture), size)]
def show(picture, title=""):
    import view
    n = round(len(picture) ** .5); view.grid(rows(picture, n), [""] * n, [""] * n, title)
