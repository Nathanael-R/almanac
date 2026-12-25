---
title: Find and join the commonest pair
stage: The parts that do the work
file: pairs.py
gives: The one move that a tokenizer repeats thousands of times
prod: Production tokenizers like `tiktoken`, `SentencePiece`, and Hugging Face `tokenizers` run this exact BPE merge idea in Rust or C++. Beware of non-English text and code: a tokenizer trained mostly on English prose can explode token counts 3x–4x on other languages, multiplying latency and API bills.
deep: tokens#How the pieces are chosen
---
One number per byte works, but it is slow: a page becomes 3,000 steps for the model. Whole words would be shorter, but there are millions of them, and a new one appears every day.

**[[bpe|Byte pair encoding]]** sits between the two. Look for the two neighbours that appear together most often. Give that pair its own number. Repeat.

```build
=== task
`count_pairs` counts every pair of neighbours. `join` replaces each occurrence of one pair with a new number, from left to right.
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

```play What would be joined first?
text words = the theme of the thesis :: Your text
===
from pairs import count_pairs
import view
top = count_pairs(list(words.encode())).most_common(6)
view.bars([(repr(bytes(p).decode("utf-8", "replace")), n, f"{n} times") for p, n in top], "Commonest neighbours", top=top[0][1] if top else 1)
if not top: view.say("Type at least two characters.")
```
