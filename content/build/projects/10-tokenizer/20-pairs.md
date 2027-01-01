---
title: Count and merge the most common pair
stage: The parts that do the work
file: pairs.py
gives: The one operation that a tokenizer repeats thousands of times
prod: `tiktoken`, `SentencePiece` and Hugging Face `tokenizers` do the same merging, just in Rust or C++ for speed. Watch out if your users don't write in English. A tokenizer trained mostly on English can use three or four times as many tokens for other languages, and you pay for each one.
deep: tokens#How the pieces are chosen
---
One number per byte makes long lists. One number per **word** would give short ones, but there are millions of words, and a new one appears every day. You want something in between: short numbers for what is common, and still a way to write everything else.

## The idea: byte pair encoding

Look at the bytes of a text and find the two neighbours that stand together most often. Give that pair a number of its own, and replace it everywhere. The list gets shorter, and nothing is lost, because you know what the new number stands for. This method is called **[[bpe|byte pair encoding]]**.

Here it is by hand, with small numbers. In `5 1 2 7 1 2` the pair `1 2` occurs twice. Call it `99`:

| Before | After |
|---|---|
| `5 1 2 7 1 2` | `5 99 7 99` |

You need two functions for this: one that counts the pairs, and one that replaces a pair.

## Counting neighbours

`ids[1:]` is the list without its first item. If you put it next to the full list, each item lines up with its right-hand neighbour. `zip` walks through both at the same time:

```python
ids = [5, 1, 2, 7]
print(ids[1:])
print(list(zip(ids, ids[1:])))
```

```output
[1, 2, 7]
[(5, 1), (1, 2), (2, 7)]
```

In the first project you counted with a dictionary and `.get`. Python has a ready-made tool for that, the `Counter`. It takes anything you can loop over and counts what is in it:

```python
from collections import Counter

counts = Counter(["a", "b", "a"])
print(counts["a"], counts["b"], counts["z"])
print(counts.most_common(1))
```

```output
2 1 0
[('a', 2)]
```

Something that never occurred simply counts as 0.

## Why replacing needs a while loop

When you find the pair, you have used up **two** items, so you must move ahead by two. A `for` loop always moves by one. A `while` loop repeats as long as its condition is true, and lets you move the position yourself:

```python
i = 0
letters = "abcde"
while i < len(letters):
    print(i, letters[i])
    i += 2
```

```output
0 a
2 c
4 e
```

`i += 2` is short for `i = i + 2`.

```predict
Q: You replace the pair `1 1` with `99` in `[1, 1, 1]`, going from left to right. What is the result?
- [99, 99] >> The middle 1 would be used twice. Once it is part of a pair, it is gone.
+ [99, 1] >> The first two become 99, the position moves ahead by two, and the last 1 has no neighbour left.
- [1, 99] >> That would be right if you started from the end.
```

```build
=== task
- `count_pairs(ids)` returns a `Counter` with every pair of neighbours. At the moment it is always empty.
- `join(ids, pair, new_id)` returns a new list in which each occurrence of `pair` is replaced by `new_id`, from left to right. At the moment it only copies the list.

In `join`, take care at the end of the list: the last item has no right-hand neighbour.
=== starter
from collections import Counter

def count_pairs(ids: list[int]) -> Counter:
    return Counter()

def join(ids: list[int], pair: tuple[int, int], new_id: int) -> list[int]:
    out, i = [], 0
    while i < len(ids):
        out.append(ids[i])
        i += 1
    return out
=== lines
return Counter() :: `zip(ids, ids[1:])` walks through neighbours: first with second, second with third. A `Counter` takes such a sequence directly.
while i < :: Why `while` and not `for`? After joining a pair you must jump over **two** items. A `for` loop cannot skip.
out.append(ids[i]) :: This copies everything. Before it, check whether this item and the next form the pair. Mind the end of the list: the last item has no neighbour.
=== check
Counts neighbours :: count_pairs([1, 2, 1, 2, 3])[(1, 2)] == 2 :: `Counter(zip(ids, ids[1:]))`
Joins a pair :: join([5, 1, 2, 7, 1, 2], (1, 2), 99) == [5, 99, 7, 99]
Does not overlap :: join([1, 1, 1], (1, 1), 99) == [99, 1] :: After a match, move on by 2.
Safe on short lists :: join([], (1, 2), 9) == [] and join([1], (1, 2), 9) == [1]
=== hint
Inside the loop: `if i < len(ids) - 1 and (ids[i], ids[i + 1]) == pair:` append `new_id` and add 2 to `i`. Otherwise do what is there now.
=== solution
from collections import Counter

def count_pairs(ids: list[int]) -> Counter:
    return Counter(zip(ids, ids[1:]))

def join(ids: list[int], pair: tuple[int, int], new_id: int) -> list[int]:
    out, i = [], 0
    while i < len(ids):
        if i < len(ids) - 1 and (ids[i], ids[i + 1]) == pair:
            out.append(new_id)
            i += 2
        else:
            out.append(ids[i])
            i += 1
    return out
```

## What you have now

You can perform one merge: find the most common pair and replace it. One merge shortens a text only a little. The next lesson repeats it hundreds of times, and small pieces begin to grow into whole words.

```play What would be joined first?
text words = the theme of the thesis :: Your text
===
from pairs import count_pairs
import view
top = count_pairs(list(words.encode())).most_common(6)
view.bars([(repr(bytes(p).decode("utf-8", "replace")), n, f"{n} times") for p, n in top], "Commonest neighbours", top=top[0][1] if top else 1)
if not top: view.say("Type at least two characters.")
```
