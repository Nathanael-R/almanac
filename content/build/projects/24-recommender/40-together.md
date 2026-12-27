---
title: People who read this
stage: The parts that do the work
file: together.py
gives: Links between articles that no text contains
prod: This is a basic form of **collaborative filtering**. It only looks at what people chose together, so it can discover odd pairs like nappies and beer. It can't help with an article published this morning, because nobody has read it yet.
deep: machine-learning | embeddings#Where vectors fail
---
Embeddings compare texts. Readers know more: those who finish "Bread for beginners" often go on to "Forms people finish", and no text explains why. Count what is read together.

Counting alone has a flaw. One article is read by half of everybody, so it goes with everything.

```predict
Q: "What a language model is" was read by 60 of 80 people. Which article is it most often read together with?
- One that really fits >> Perhaps. But it stands in nearly every list, whatever the subject.
+ With almost any, simply because everybody reads it >> So you must ask: more often than its popularity explains?
- With none >> The opposite.
```

```build
=== task
For every other article, count in how many `histories` it appears together with `item`. Ignore pairs seen fewer than `least` times. The score is `both / sqrt(readers of item × readers of the other)`. Return the `k` best `(id, score)`, highest first, then by id. Somebody who opened an article twice counts once.
=== starter
import math
from collections import Counter

def also_read(item: str, histories: list[list[str]], k: int = 5, least: int = 2) -> list[tuple[str, float]]:
    sets = [list(h) for h in histories]
    readers = Counter(key for s in sets for key in s)
    shared = Counter(key for s in sets if item in s for key in s if key != item)
    scored = [(key, both) for key, both in shared.items() if both]
    return sorted(scored, key=lambda p: (-p[1], p[0]))[:k]
=== lines
sets = [list(h) for h in histories] :: One person who opens a page forty times becomes forty readers.
both :: Plain counts. The most popular article wins every list.
if both :: One single reader makes a perfect pair. That is an accident and not a pattern.
=== check
Finds what goes together :: also_read("x", [["x", "y"], ["x", "y"], ["z"], ["z", "x"], ["z"], ["z"]], 1)[0][0] == "y"
Popular is not the same as fitting :: also_read("x", [["x", "y", "p"], ["x", "y", "p"], ["x", "p"]] + [["p"]] * 20, 2)[0][0] == "y"
One reader is no pattern :: also_read("x", [["x", "y"]], 5) == []
Counts people, not clicks :: also_read("x", [["x", "y", "y", "y"], ["x", "z"], ["x", "z"]], 5) == [("z", 2 / math.sqrt(3 * 2))]
Works on real readers :: also_read("b1", list(READERS.values()), 3)[0][0] != "b1"
=== helpers
import math
from library import READERS
=== hint
`Counter(k for s in sets for k in s)` counts the readers of every article. Do the same for the sets that contain `item`.
=== solution
import math
from collections import Counter

def also_read(item: str, histories: list[list[str]], k: int = 5, least: int = 2) -> list[tuple[str, float]]:
    sets = [set(h) for h in histories]
    readers = Counter(key for s in sets for key in s)
    shared = Counter(key for s in sets if item in s for key in s if key != item)
    scored = [(key, both / math.sqrt(readers[item] * readers[key])) for key, both in shared.items() if both >= least]
    return sorted(scored, key=lambda p: (-p[1], p[0]))[:k]
```
