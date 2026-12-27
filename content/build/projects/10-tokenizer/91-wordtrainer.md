---
title: Train on a real file, without waiting all day
stage: The working program
file: wordtrainer.py
gives: Training that scales, and tokens that never swallow half a sentence
prod: GPT's tokenizers also split text with a pattern before they merge anything. It explains some odd behaviour, like long numbers being cut into groups of three digits.
deep: tokens
---
Your first trainer walks through the whole text for every new rule. On a book, that takes hours. It also learns merges across words, such as `e t` from "the text".

Real trainers cut the text into **pieces** first, and count each different piece once. "the" appears 60,000 times in a book but needs work only once.

A piece takes the space **before** a word with it. That is why " cat" and "cat" are different tokens in GPT.

```build
=== task
`pieces(text)` cuts the text so that joining the pieces gives the text back, letter for letter. `train_words` counts each different piece once, adds up pairs **times how often the piece appears**, and learns rules until `vocab_size`. It stops when the best pair appears fewer than 2 times.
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
