---
title: Would they have read it?
stage: The working program
file: replay.py
gives: A score for a recommender, before anybody sees it
prod: This replay only knows about things people found without your help, so it can't tell you how a new suggestion would do. Use it to drop the bad ideas cheaply, then run an [[ab-test]] on the good ones.
deep: retrieval-evaluation | agents-and-experiments#A/B tests, in practice
---
Go back in time. Take away the last article somebody read, ask for five suggestions, and look whether it is among them. Do that for all readers: the [[hit-rate]].

One number alone says nothing. Compare it with something simple: always suggest the five most read articles. Many clever systems lose to that.

```build
=== task
`replay(readers, suggest, k)` hides the last article of every history with at least two, calls `suggest(rest, others, k)`, and returns the share of hits. `others` are the histories of **everybody else**, never of the reader being tested. `most_read` is the simple rival: the `k` most frequent articles in `others` that are not in the history.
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
