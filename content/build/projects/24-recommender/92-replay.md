---
title: Offline evaluation: test it on the past
stage: The working program
file: replay.py
gives: A score for a recommender, before anybody sees it
prod: This replay only knows about things people found without your help, so it can't tell you how a new suggestion would do. Use it to drop the bad ideas cheaply, then run an [[ab-test]] on the good ones.
deep: retrieval-evaluation | agents-and-experiments#A/B tests, in practice
---
You want to know whether the suggestions are any good, before real readers see them. You do have something valuable: a record of what 80 people actually read. So go back in time.

## Hide the last article

Take away the last article that somebody read. Ask for five suggestions based on the rest. Is the hidden article among them? That is a **hit**. The share of readers with a hit is called the [[hit-rate]].

```python
history = ["a1", "a2", "b1"]
rest, hidden = history[:-1], history[-1]
print(rest, hidden)

suggestions = ["b1", "c2", "a4"]
print(hidden in suggestions, 0 + (hidden in suggestions))
```

```output
['a1', 'a2'] b1
True 1
```

`history[:-1]` is everything but the last. And as you know, `True` counts as 1 when you add.

## 40%: is that good?

Nobody can say, without something to compare it with. So build a simple rival, a **baseline**: always suggest what is read most. Many clever systems lose against that. Yours must beat it, or it is not worth running.

## No peeking

There is one mistake that makes any test worthless. The recommender must not see the hidden article anywhere, not in the history you pass, and also not in the data about other readers. If the tested person is still in there, `also_read` finds the answer. This is called [[data-leakage]]. The test shows a splendid number, and on the first real day it is gone.

```python
readers = {"ada": ["a1", "b1"], "ravi": ["a1", "c1"], "mei": ["b1"]}
name = "ada"
print([h for other, h in readers.items() if other != name])
```

```output
[['a1', 'c1'], ['b1']]
```

```predict
Q: Yesterday the hit rate was 34%. After a small change it is 91%. What do you do first?
- Announce it >> Jumps like that are nearly always a mistake in the test.
+ Look for a leak >> The better the number, the harder you should look. Can the recommender see the hidden article somewhere?
- Go back to the old version >> You do not know yet whether the change is bad. First find out what happened.
```

```build
=== task
`most_read` is finished. In `replay`, two lines let the answer leak out:

1. `others` should contain the histories of everybody **except** the tested reader.
2. Pass `suggest` the history **without** its last article.
=== starter
from collections import Counter

def most_read(history: list[str], others: list[list[str]], k: int = 5) -> list[str]:
    counts = Counter(key for h in others for key in set(h) if key not in history)
    return [key for key, _ in sorted(counts.items(), key=lambda p: (-p[1], p[0]))[:k]]

def replay(readers: dict[str, list[str]], suggest, k: int = 5) -> float:
    hits = tested = 0
    for name, history in readers.items():
        if len(history) < 2:
            continue
        others = list(readers.values())
        tested += 1
        hits += history[-1] in suggest(history, others, k)
    return hits / tested if tested else 0.0
=== lines
others = list(readers.values()) :: The hidden article is in the data that the recommender may look at. This is [[data-leakage]]: a splendid score that disappears on the first day in production.
suggest(history, others, k) :: Hands over the answer along with the question.
=== check
Counts hits :: replay({"a": ["x", "y"], "b": ["x", "z"]}, lambda h, o, k: ["y"], 1) == 0.5
Hides the last one :: _seen_history() == ["x"]
Keeps the reader out of the data :: replay({"a": ["x", "secret"], "b": ["x", "z"]}, lambda h, o, k: ["secret"] if any("secret" in y for y in o) and len(o) == 2 else [], 1) == 0
Too short to test :: replay({"a": ["x"], "b": ["x", "y"]}, lambda h, o, k: ["y"], 1) == 1
Beats the simple rival :: replay(READERS, suggest, 5) > replay(READERS, most_read, 5)
=== helpers
from library import READERS
from suggest import suggest
def _seen_history():
    got = []; replay({"a": ["x", "y"]}, lambda h, o, k: got.append(h) or [], 1); return got[0]
=== hint
Count the tested readers yourself. Those with one article do not belong in the total.
=== solution
from collections import Counter

def most_read(history: list[str], others: list[list[str]], k: int = 5) -> list[str]:
    counts = Counter(key for h in others for key in set(h) if key not in history)
    return [key for key, _ in sorted(counts.items(), key=lambda p: (-p[1], p[0]))[:k]]

def replay(readers: dict[str, list[str]], suggest, k: int = 5) -> float:
    hits = tested = 0
    for name, history in readers.items():
        if len(history) < 2:
            continue
        others = [h for other, h in readers.items() if other != name]
        tested += 1
        hits += history[-1] in suggest(history[:-1], others, k)
    return hits / tested if tested else 0.0
```

## What you have now

A number for your recommender, and a simple rival to compare it with. The test has a limit. It only knows what people found without your help, so it cannot tell how they would react to something new. Use it to sort out weak ideas cheaply, and then try the good ones on real readers in an [[ab-test]].

All that is missing is a way to use it without writing Python.

```play Clever against simple
range k = 1 10 1 5 :: Suggestions on the page
===
import view
from library import READERS
from replay import replay, most_read
from suggest import suggest
a, b = replay(READERS, suggest, int(k)), replay(READERS, most_read, int(k))
view.bars([("Yours", a, f"{a:.0%}", "good" if a > b else "bad"), ("Always the most read", b, f"{b:.0%}")], "The hidden article was on the list")
view.say("The readers are generated and rather predictable. Real people are harder.")
```

```work Mara, product
"The new recommender gets 91% in the test. Can we announce it?"
- "Yes, great number!" >> The old one had 34%. Jumps like that are nearly always a mistake in the test.
+ "First I want to know what it could see. If the hidden article was in its data, the 91% mean nothing." >> The healthy reflex: the better the number, the harder you look.
- "Offline numbers never mean anything." >> They mean a lot, once nothing leaks.
```
