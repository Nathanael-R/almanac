---
title: Count things with a dictionary, then sort them
stage: A program that works
file: tally.py
gives: How often each thing occurs, the most frequent first
prod: Counting and sorting is the first step of most data work: the most common errors, the most asked questions, the most used words. In project 2 the same idea finds the most common letter pairs.
deep: evaluation#Start by reading
---
Your help desk says "I don't know that yet. I have written it down for the team." The second half is not true yet. To make it true, you need to know which unanswered questions come up **most often**, because those are worth answering first. This lesson does the counting. The next one keeps the counts.

## A dictionary can count

Use the thing you count as the key, and the number as the value. The first time you meet something, it is not in the dictionary yet, and asking for a missing key is an error:

```python
counts = {}
try:
    counts["dog"] = counts["dog"] + 1
except KeyError as problem:
    print("KeyError:", problem)
```

```output
KeyError: 'dog'
```

(`try` and `except` catch an error so the program can go on. You will use them yourself in the last lesson of this project.)

`.get(key, 0)` solves it. It means "the value for this key, or 0 if there is none":

```python
counts = {}
for animal in ["dog", "cat", "dog"]:
    counts[animal] = counts.get(animal, 0) + 1
print(counts)
```

```output
{'dog': 2, 'cat': 1}
```

## Sorting pairs by their number

`.items()` turns a dictionary into pairs, such as `("dog", 2)`. A pair in round brackets is a **tuple**, a small fixed list. `pair[0]` is the key and `pair[1]` is the count.

`sorted(...)` puts values in order, but it needs to know what to compare. You tell it with `key=`, and a **lambda**, which is a tiny function without a name. `lambda pair: pair[1]` means "given a pair, use its second part":

```python
counts = {"cat": 1, "dog": 5, "fox": 3}
print(sorted(counts.items(), key=lambda pair: pair[1]))
print(sorted(counts.items(), key=lambda pair: -pair[1]))
```

```output
[('cat', 1), ('fox', 3), ('dog', 5)]
[('dog', 5), ('fox', 3), ('cat', 1)]
```

`sorted` starts with the smallest. The minus sign makes the largest count the smallest number, so it comes first.

Finally, `values[:2]` takes the first two items of a list. This is a **slice**: everything up to, but not including, position 2.

```predict
Q: `counts` is `{"dog": 2}`. What does `counts.get("cat", 0)` give, and what is in `counts` afterwards?
+ It gives 0, and `counts` is unchanged >> `.get` only looks. Nothing is stored until you assign with `counts["cat"] = ...`.
- It gives 0, and `counts` now also has `"cat": 0` >> Looking something up never adds it.
- It stops with a KeyError >> That is `counts["cat"]`. `.get` exists to avoid it.
```

```build
=== task
Finish two functions.

- `tally(items)` returns a dictionary with the number of times each item occurs. Right now every count stays at 1.
- `most_common(counts, n)` returns the `n` pairs with the highest counts, highest first. Right now the lowest come first.
=== starter
def tally(items: list[str]) -> dict[str, int]:
    counts = {}
    for item in items:
        counts[item] = 1
    return counts

def most_common(counts: dict[str, int], n: int) -> list[tuple]:
    return sorted(counts.items(), key=lambda pair: pair[1])[:n]
=== lines
counts[item] = 1 :: This forgets what was counted before. Take the old count with `.get(item, 0)` and add 1.
key=lambda pair: pair[1] :: Smallest first. A minus sign turns the order around.
=== check
Counts every item :: tally(["dog", "cat", "dog"]) == {"dog": 2, "cat": 1} :: `counts.get(item, 0) + 1`
Nothing in, nothing out :: tally([]) == {}
The most frequent come first :: most_common({"cat": 1, "dog": 5, "fox": 3}, 2) == [("dog", 5), ("fox", 3)] :: `-pair[1]`
Asking for too many is fine :: most_common({"cat": 1}, 10) == [("cat", 1)]
=== helpers

=== hint
`counts[item] = counts.get(item, 0) + 1`, and `key=lambda pair: -pair[1]`.
=== solution
def tally(items: list[str]) -> dict[str, int]:
    counts = {}
    for item in items:
        counts[item] = counts.get(item, 0) + 1
    return counts

def most_common(counts: dict[str, int], n: int) -> list[tuple]:
    return sorted(counts.items(), key=lambda pair: -pair[1])[:n]
```

## What you can do now

You can count anything and rank it. There is one limit: `tally` needs all the items at once, in a list. Questions arrive one at a time, over a whole day. So something has to remember the counts between two questions, and the next lesson introduces the tool for that, the object.

```play Count the words of a text
text words = the cat and the dog and the bird :: Some words
===
from tally import tally, most_common
import view
top = most_common(tally(words.split()), 6)
view.bars([(w, n, str(n)) for w, n in top], "How often each word occurs", top=top[0][1] if top else 1)
if not top: view.say("Type a few words.")
```
