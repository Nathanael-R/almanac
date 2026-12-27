---
title: Remember what is missing
stage: A program that works
file: openlist.py
gives: A list of unanswered questions, the most frequent first
prod: If you're not sure what to work on next week, read the list of questions your bot got wrong. Bigger teams do the same thing and call it error analysis.
deep: evaluation#Start by reading
---
When the program does not know, somebody should hear about it. We need something that **keeps** data and can **do** things with it. That is an **object**, and a `class` is the plan for it.

`self` means "this object". `self.counts` is the list that belongs to it, and it is still there at the next call. You have used objects all along: a text is one, and `.lower()` is something it can do.

```build
=== task
`OpenList` starts empty. `add(question)` counts a question, and treats "Dogs allowed?" and "dogs allowed" as the same. `top(n)` gives the `n` most frequent as `(question, count)`, most frequent first.
=== starter
from cleaning import clean

class OpenList:
    def __init__(self):
        counts = {}

    def add(self, question: str) -> None:
        key = question
        self.counts[key] = 1

    def top(self, n: int) -> list[tuple]:
        return sorted(self.counts.items(), key=lambda pair: pair[1])[:n]
=== lines
counts = {} :: Without `self.` this is a label that disappears at the end of the function. Then `add` finds nothing: *'OpenList' object has no attribute 'counts'*.
key = question :: `clean` gives the plain words, and `" ".join(…)` glues them back into one text.
self.counts[key] = 1 :: This forgets the earlier ones. `.get(key, 0)` means: the number so far, or 0 if there is none yet.
key=lambda pair: pair[1] :: `sorted` puts the smallest first. A minus turns the order around. `lambda` is a tiny function without a name: it says what to sort by.
=== check
Starts empty :: OpenList().top(3) == []
Counts :: _l("dogs", "dogs", "cats").top(1) == [("dogs", 2)]
The same question in other clothes :: _l("Dogs allowed?", "dogs allowed").top(1) == [("dogs allowed", 2)]
Most frequent first :: _l("a1", "b1", "b1").top(2) == [("b1", 2), ("a1", 1)]
Two lists do not mix :: _l("x").top(5) == [("x", 1)] and OpenList().top(5) == []
=== helpers
def _l(*qs):
    o = OpenList()
    for q in qs: o.add(q)
    return o
=== hint
`self.counts` in `__init__`, then `self.counts.get(key, 0) + 1`.
=== solution
from cleaning import clean

class OpenList:
    def __init__(self):
        self.counts = {}

    def add(self, question: str) -> None:
        key = " ".join(clean(question))
        self.counts[key] = self.counts.get(key, 0) + 1

    def top(self, n: int) -> list[tuple]:
        return sorted(self.counts.items(), key=lambda pair: -pair[1])[:n]
```
