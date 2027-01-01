---
title: Collaborative filtering: what is read together
stage: The parts that do the work
file: together.py
gives: Links between articles that no text contains
prod: This is a basic form of **collaborative filtering**. It only looks at what people chose together, so it can discover odd pairs like nappies and beer. It can't help with an article published this morning, because nobody has read it yet.
deep: machine-learning | embeddings#Where vectors fail
---
People who finish "Bread for beginners" often go on to "Forms people finish". Comparing the texts would never tell you that. Something in the readers connects the two. You do not need to know why. It is enough to **count** which articles are read by the same people. This is a simple form of **collaborative filtering**.

## Counting pairs

```python
from collections import Counter

histories = [["bread", "forms"], ["bread", "forms", "news"], ["news"], ["news", "bread"]]
sets = [set(h) for h in histories]
together = Counter(key for s in sets if "bread" in s for key in s if key != "bread")
print(sorted(together.items()))
```

```output
[('forms', 2), ('news', 2)]
```

Read the long line like this: for every reader who has read about bread, and for everything else in their history, count one.

`set(h)` is important. Somebody who opened a page forty times is still one reader.

## Popular is not the same as fitting

Both articles were read twice together with bread. But news was read by three people in all, and forms only by two, who both read about bread. So *forms* fits better.

You have to divide by popularity. A common way is to divide by the square root of both numbers of readers, multiplied:

```python
import math

readers = {"bread": 3, "forms": 2, "news": 3}
for other in ["forms", "news"]:
    print(other, round(2 / math.sqrt(readers["bread"] * readers[other]), 2))
```

```output
forms 0.82
news 0.67
```

The highest possible result is 1: both articles have exactly the same readers.

## One reader is no pattern

If a rare article was read by a single person, it goes perfectly with everything that person read. That is an accident. So ignore pairs that were seen fewer than `least` times.

```predict
Q: "What a language model is" was read by 60 of 80 people. Which article is it most often read together with, if you only count?
- One that really fits >> Perhaps, but it stands in nearly every list, whatever the subject is.
+ Almost any, simply because everybody reads it >> So the right question is: more often than its popularity explains?
- None >> On the contrary, it appears together with everything.
```

```build
=== task
`also_read(item, histories, k, least)` returns the `k` best pairs of `(id, score)`. Two lines are wrong:

1. Count each reader once, even if they opened an article several times.
2. Leave out pairs that were seen fewer than `least` times, and divide `both` by the square root of the two numbers of readers.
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

## What you have now

A second source of suggestions, which can find surprising pairs. Its weakness is the opposite of the first: an article published this morning has no readers yet, so nobody can have read it together with anything.

The same problem exists for people. What do you show somebody who has just arrived?
