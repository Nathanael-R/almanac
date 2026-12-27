---
title: Is it good, varied, and your own?
stage: The working program
file: quality.py
gives: Three numbers for a thing people judge by eye
prod: Teams use models that score how well a picture fits its words, and they also ask people to choose between two pictures. The check for copied images is the one the lawyers will ask you about.
deep: image-generation#Judging pictures | evaluation
---
"Looks nice" does not survive a thousand pictures a day. Three questions can be measured. Does it show what was asked? Are the pictures different from each other? Is one of them simply a training picture?

Your small model will score badly on the last one. It knows 38 pictures by heart, and that is an honest lesson: **a model with too little data copies**.

```build
=== task
`distance` is the average absolute difference per dot. `report(made, wanted, album)` returns the shares `match` (the nearest album picture has the wanted kind), `variety` (different pictures among those made, after rounding, divided by their number) and `copies` (nearest album picture closer than `line`).
=== starter
def distance(a: list[float], b: list[float]) -> float:
    return sum(abs(x - y) for x, y in zip(a, b)) / len(a)

def report(made: list[list[float]], wanted: str, album: dict, line: float = 0.05) -> dict[str, float]:
    match = copies = 0
    for p in made:
        nearest, kind = min(((q, kind) for kind, qs in album.items() for q in qs), key=lambda pair: distance(p, pair[0]))
        match += kind == wanted
        copies += distance(p, nearest) == 0
    variety = len({tuple(p) for p in made})
    return {"match": match / len(made), "variety": variety / len(made), "copies": copies / len(made)}
=== lines
tuple(p) :: Two pictures that differ in the tenth decimal count as different. Variety is always 100%.
distance(p, nearest) == 0 :: Copies are never exact to the last digit. This check would call a photocopy an original.
=== check
Finds the kind :: report([ALBUM["box"][0]], "box", ALBUM)["match"] == 1 and report([ALBUM["box"][0]], "cross", ALBUM)["match"] == 0
Notices repetition :: report([ALBUM["box"][0], [v * .99 for v in ALBUM["box"][0]]], "box", ALBUM)["variety"] == .5
Notices copies :: report([[v * .98 for v in ALBUM["box"][0]]], "box", ALBUM)["copies"] == 1
Something new is no copy :: report([[-v for v in ALBUM["box"][0]]], "box", ALBUM)["copies"] == 0
=== helpers
from album import ALBUM
=== hint
`min(((distance(p, q), kind, q) for kind, qs in album.items() for q in qs), key=lambda t: t[0])` finds the nearest and its kind.
=== solution
def distance(a: list[float], b: list[float]) -> float:
    return sum(abs(x - y) for x, y in zip(a, b)) / len(a)

def report(made: list[list[float]], wanted: str, album: dict, line: float = 0.05) -> dict[str, float]:
    match = copies = 0
    for p in made:
        nearest, kind = min(((q, kind) for kind, qs in album.items() for q in qs), key=lambda pair: distance(p, pair[0]))
        match += kind == wanted
        copies += distance(p, nearest) < line
    variety = len({tuple(round(v) for v in p) for p in made})
    return {"match": match / len(made), "variety": variety / len(made), "copies": copies / len(made)}
```

```play Judge twelve pictures
select want = box, cross, stripes, corner :: Asked for
pick strength = 1:Guidance 1, 3:Guidance 3, 9:Guidance 9 :: Setting
===
from album import ALBUM
from guidance import guided
from quality import report
import view
r = report([guided(want, s, strength, 8) for s in range(12)], want, ALBUM)
view.bars([("Shows what was asked", r["match"], f"{r['match']:.0%}", "good"), ("Different ones", r["variety"], f"{r['variety']:.0%}"), ("Copies of training pictures", r["copies"], f"{r['copies']:.0%}", "bad" if r["copies"] > .1 else "good")])
```
