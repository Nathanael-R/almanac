---
title: Make training fast: count each word once
stage: The working program
file: wordtrainer.py
gives: Training that works on large files, with tokens that stay inside words
prod: GPT's tokenizers also split text with a pattern before they merge anything. It explains some odd behaviour, like long numbers being cut into groups of three digits.
deep: tokens
---
Your first trainer walks through the entire text for every new rule. With a book and a few thousand rules, that takes hours. It has a second weakness: it learns merges across word borders, such as `e t` from "the text", and those are rarely useful.

One idea solves both.

## Split first, then count each piece once

The word "the" may occur 60,000 times in a book, but it always merges in the same way. So cut the text into **pieces** first, and store each different piece once, together with how often it occurs:

```python
from collections import Counter

print(Counter(["the", " cat", " and", " the", " dog", " and"]))
```

```output
Counter({' and': 2, 'the': 1, ' cat': 1, ' the': 1, ' dog': 1})
```

When you count pairs, a pair inside the piece " and" then counts twice, because there are two copies of it. Merges can no longer cross a border, because the pieces never touch.

A piece includes the space **before** the word. That is why `the` and ` the` are two different pieces here, and why " cat" and "cat" are different tokens in GPT.

## Cutting with a pattern

A **regular expression** is a small language for describing text patterns. `re.findall` returns everything that matches:

```python
import re

print(re.findall(r"[a-z]+", "the cat, 42!"))
print(re.findall(r" ?[a-z]+", "the cat, 42!"))
print(re.findall(r" ?[a-z]+| ?\d{1,3}| ?[^\s\w]+", "the cat, 42!"))
```

```output
['the', 'cat']
['the', ' cat']
['the', ' cat', ',', ' 42', '!']
```

| Part | Meaning |
|---|---|
| `[a-z]+` | one or more small letters |
| ` ?` | a space, or no space |
| `\d{1,3}` | one to three digits |
| `[^\s\w]+` | characters that are neither spaces nor letters nor digits, such as `,` or `!` |
| `\s+` | spaces and line breaks |
| <code>&#124;</code> | or |

Look at the first line of output. What the pattern does not describe is simply **missing**, without a warning. For a tokenizer this is a serious mistake: if you join all pieces, you must get back exactly the text you started with.

```predict
Q: You store each different piece once but forget how often it occurred, so every piece counts as 1. What goes wrong?
- Nothing, the pairs are the same >> The same pairs exist, but their counts are what decides.
+ A rare word weighs as much as "the" >> The most common pairs are no longer the most common in the text, so the rules fit it badly.
- Training becomes slow again >> It stays fast. The result is just poor.
```

```build
=== task
Two functions, three mistakes.

1. `pieces(text)` must lose nothing. The pattern covers letters and digits, but not punctuation, underscores (`_`) and white space. Add ` ?[^\s\w]+`, `_+` and `\s+`, separated by `|`.
2. In `train_words`, `seqs` should hold each different piece with the number of times it occurs. `Counter(...).items()` gives you these pairs.
3. When counting, a pair inside a piece that occurs `n` times counts `n` times.

The rest is the training loop you already know.
=== starter
import re
from collections import Counter
from pairs import join
from textbytes import to_bytes

PIECE = re.compile(r" ?[^\W\d_]+| ?\d{1,3}")

def pieces(text: str) -> list[str]:
    return PIECE.findall(text)

def train_words(text: str, vocab_size: int) -> dict[tuple[int, int], int]:
    seqs = [(to_bytes(w), 1) for w in set(pieces(text))]
    rules = {}
    for new_id in range(256, vocab_size):
        found = Counter()
        for ids, n in seqs:
            for pair in zip(ids, ids[1:]):
                found[pair] += 1
        if not found or max(found.values()) < 2:
            break
        pair = found.most_common(1)[0][0]
        rules[pair] = new_id
        seqs = [(join(ids, pair, new_id), n) for ids, n in seqs]
    return rules
=== lines
seqs = [(to_bytes(w), 1) for w in set(pieces(text))] :: Every word counts once, so a rare word weighs as much as "the". Keep how often each piece appears.
found[pair] += 1 :: The pair is in all `n` copies of this piece.
\d{1,3} :: Commas, line breaks and `_` match nothing, so they vanish from the text.
=== check
Nothing is lost :: all("".join(pieces(t)) == t for t in ["the cat.", "a_b  c\n\n12345 €!", "", " héllo 你好 🙂"])
A space travels with its word :: pieces("the cat sat") == ["the", " cat", " sat"]
Numbers in groups of three :: pieces("12345") == ["123", "45"]
Frequent words win :: list(train_words("aa " + "bc " * 9, 257)) == [(32, 98)]
No token crosses two words :: not any(b" " in v[1:] for v in _vocab().values() if len(v) > 1 and v.strip())
Stops when nothing repeats :: train_words("abc", 300) == {}
=== helpers
from corpus import TEXT
from decoder import build_vocab
def _vocab(): return build_vocab(train_words(TEXT, 320))
=== hint
For every sequence and its count `n`: `for pair, k in count_pairs(ids).items(): found[pair] += k * n` also works.
=== solution
import re
from collections import Counter
from pairs import join
from textbytes import to_bytes

PIECE = re.compile(r" ?[^\W\d_]+| ?\d{1,3}| ?[^\s\w]+|_+|\s+")

def pieces(text: str) -> list[str]:
    return PIECE.findall(text)

def train_words(text: str, vocab_size: int) -> dict[tuple[int, int], int]:
    seqs = [(to_bytes(w), n) for w, n in Counter(pieces(text)).items()]
    rules = {}
    for new_id in range(256, vocab_size):
        found = Counter()
        for ids, n in seqs:
            for pair in zip(ids, ids[1:]):
                found[pair] += n
        if not found or max(found.values()) < 2:
            break
        pair = found.most_common(1)[0][0]
        rules[pair] = new_id
        seqs = [(join(ids, pair, new_id), n) for ids, n in seqs]
    return rules
```

## What you have now

The same method as before, but fast enough for real files. GPT's tokenizers also cut the text with a pattern before they merge anything. It explains some odd behaviour, for example that long numbers are split into groups of three digits.

The parts are now spread over seven files. Next you put them into one object that you can save and give to someone else.
