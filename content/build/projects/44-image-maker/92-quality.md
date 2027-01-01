---
title: Measure quality, variety and copying
stage: The working program
file: quality.py
gives: Three numbers for a thing people judge by eye
prod: Teams use models that score how well a picture fits its words, and they also ask people to choose between two pictures. The check for copied images is the one the lawyers will ask you about.
deep: image-generation#Judging pictures | evaluation
---
"Looks nice" works for ten pictures. With a thousand a day, you need numbers. Beauty is hard to measure, but three other questions can be answered, and they are at least as important.

1. **Match**: does the picture show what was asked for?
2. **Variety**: are the pictures different, or always the same one?
3. **Copies**: is it something new, or simply a picture from the training data?

The third question is the one that lawyers ask.

## How similar are two pictures?

Take the average difference per dot. To judge a new picture, look for the most similar one in the album:

```python
from album import ALBUM

def distance(a, b):
    return sum(abs(x - y) for x, y in zip(a, b)) / len(a)

new = [v * 0.98 for v in ALBUM["cross"][4]]
nearest, kind = min(((q, kind) for kind, qs in ALBUM.items() for q in qs), key=lambda pair: distance(new, pair[0]))
print(kind, round(distance(new, nearest), 3), distance(new, nearest) == 0)
```

```output
cross 0.02 False
```

The nearest one is a cross, so it shows a cross. And the distance is tiny, so it is practically a copy. But it is **not exactly** 0. A check with `== 0` would call a photocopy an original. So use a small limit.

## Count different pictures

The same problem appears with variety. Two pictures that differ only in the third decimal are the same for any person. Round before you compare:

```python
made = [[0.99, -1.0], [1.0, -0.98], [-1.0, 1.0]]
print(len({tuple(p) for p in made}), "different without rounding")
print(len({tuple(round(v) for v in p) for p in made}), "different with rounding")
```

```output
3 different without rounding
2 different with rounding
```

A set contains everything only once. Lists cannot be in a set, so each picture is turned into a tuple.

```predict
Q: Your little model gets nearly 100% for copies. Why?
- The check is wrong >> It is right, and it says something true about this model.
+ It knows only 38 pictures, and knows them by heart >> A model with too little data copies. With millions of pictures it has to learn general rules, but single pictures can still be memorised.
- The seed was always the same >> Different seeds give different pictures, but all of them come from the album.
```

```build
=== task
In `report`, two comparisons are too exact:

1. Count a picture as a copy if the distance is **below** `line`, not only if it is 0.
2. For the variety, round every value before you collect the pictures in the set.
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

## What you have now

Three numbers that you can calculate for every picture, automatically. Teams also use models that judge how well a picture fits the words, and they ask people which of two pictures they prefer.

What is still missing is the program that people will actually use.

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
