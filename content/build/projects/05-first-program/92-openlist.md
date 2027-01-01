---
title: Objects: remember the unanswered questions
stage: A program that works
file: openlist.py
gives: A list of unanswered questions, the most frequent first
prod: If you're not sure what to work on next week, read the list of questions your bot got wrong. Bigger teams do the same thing and call it error analysis.
deep: evaluation#Start by reading
---
In the last lesson you counted a finished list. But questions come in one at a time, and the program has to remember the earlier ones. A normal function cannot do that: its variables disappear when it returns.

## An object keeps data and works on it

An **object** bundles some data with the functions that use that data. You have used objects all along. A list is one: it keeps its values, and `.append` is something it can do.

With `class` you describe your own kind of object. Here is one that counts clicks:

```python
class Counter:
    def __init__(self):
        self.clicks = 0

    def click(self):
        self.clicks = self.clicks + 1

door = Counter()
door.click()
door.click()
window = Counter()
print(door.clicks, window.clicks)
```

```output
2 0
```

- `class Counter:` is the plan. `Counter()` builds an object from that plan, and you can build as many as you like.
- `__init__` runs once when an object is built. It sets up the starting data. The name has two underscores on each side.
- Functions inside a class are called **methods**. Their first parameter, `self`, is the object itself. Python fills it in for you, so you write `door.click()` with empty brackets.
- `self.clicks` belongs to the object and is still there at the next call. A plain `clicks = 0` would be an ordinary variable, gone when the method ends.

`door` and `window` each have their own number. They do not disturb each other.

## The same question in different clothes

"Dogs allowed?" and "dogs allowed" should be counted together. You already have `clean`, which gives a list of plain words. `" ".join(...)` glues such a list back into one text, with a space between the words:

```python
from cleaning import clean

print(" ".join(clean("Dogs allowed?")))
print(" ".join(clean("dogs  ALLOWED")))
```

```output
dogs allowed
dogs allowed
```

Both give the same text, so they can share one key in the dictionary.

```predict
Q: Someone writes `counts = {}` instead of `self.counts = {}` in `__init__`. When does the program fail?
- Immediately, when the object is built >> That line is valid Python. It creates a variable that vanishes a moment later.
+ At the first call of a method that uses `self.counts` >> The message is *'OpenList' object has no attribute 'counts'*. The cause is in another place than the crash.
- Never >> The object has no `counts`, so the first use has to fail.
```

```build
=== task
`OpenList` keeps count of unanswered questions.

- `add(question)` counts one question. Different spellings of the same words count as the same question.
- `top(n)` gives the `n` most frequent as pairs `(question, count)`, most frequent first.

There are four mistakes, and you have seen the cure for each: where the data is kept, the key, the counting, and the result of `top`. For the last one, use `most_common` from the previous lesson, which is already imported.
=== starter
from cleaning import clean
from tally import most_common

class OpenList:
    def __init__(self):
        counts = {}

    def add(self, question: str) -> None:
        key = question
        self.counts[key] = 1

    def top(self, n: int) -> list[tuple]:
        return []
=== lines
counts = {} :: This variable disappears when `__init__` ends. Store it on the object with `self.`.
key = question :: Every spelling gets its own count this way. Clean the question and join the words again.
self.counts[key] = 1 :: This forgets the earlier ones. Use `.get(key, 0) + 1`, as in the last lesson.
return [] :: The sorting is already written. Call `most_common` from the last lesson with the counts of this object and `n`.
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
`self.counts` in `__init__`, then `self.counts.get(key, 0) + 1`. `top` is one line: `return most_common(self.counts, n)`.
=== solution
from cleaning import clean
from tally import most_common

class OpenList:
    def __init__(self):
        self.counts = {}

    def add(self, question: str) -> None:
        key = " ".join(clean(question))
        self.counts[key] = self.counts.get(key, 0) + 1

    def top(self, n: int) -> list[tuple]:
        return most_common(self.counts, n)
```

## What you can do now

The promise is true: unanswered questions are remembered, and the most frequent one is at the top. If you ever wonder what to improve next in an AI product, start with a list like this. Working through the failures and grouping them is called [[error-analysis]].

You now have all the parts. In the last lesson they become one program.
