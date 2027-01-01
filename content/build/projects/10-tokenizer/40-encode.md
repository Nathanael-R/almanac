---
title: Encode new text with the learned rules
stage: The parts that do the work
file: encoder.py
gives: Text in, token numbers out, as a real tokenizer does it
prod: `tiktoken` does the same thing in Rust, at over a million tokens a second. Use the tokenizer that belongs to your model when you count. If you guess with `len(text) / 4`, or borrow another model's tokenizer, your cost estimates will be off and some prompts won't fit.
deep: tokens#What tokens explain
---
Training gave you a list of rules. **Encoding** applies them to any text, and the result is the list of [[token|tokens]] that a model reads.

## Which rule goes first?

You start with the bytes of the text and merge until no rule fits any more. Often several rules fit at the same time. Then you must choose, and the choice changes the result:

- In training you took the pair that was **most common** in the text.
- In encoding you take the pair whose rule was **learned first**, that is, the one with the lowest number.

Why? The model was trained on tokens that were made in exactly this order. If you merge in another order, you get other tokens for the same text, and the model has never seen them.

## Finding the pair with the lowest number

`min` gives the smallest item. With `key=` you say what to compare, as you did with `sorted` in the first project. Some pairs have no rule at all, so they have to lose against every pair that has one. `float("inf")` is infinity, a number larger than all others:

```python
rules = {("b", "c"): 256, ("a", "b"): 257}
present = [("a", "b"), ("b", "c"), ("c", "d")]
for pair in present:
    print(pair, rules.get(pair, float("inf")))
print(min(present, key=lambda p: rules.get(p, float("inf"))))
```

```output
('a', 'b') 257
('b', 'c') 256
('c', 'd') inf
('b', 'c')
```

If even the winner has no rule, then no pair has one, and you are finished.

```predict
Q: The rules are `(b, c) → 256` and `(a, b) → 257`. You encode `abc`. What comes out?
+ `a` and 256 >> The rule for `bc` was learned first, so it is applied first. After that there is no `b` left for the other rule.
- 257 and `c` >> This is what you get if you go from left to right and take the first rule that fits.
- 256 and 257 >> The `b` cannot be used twice.
```

```build
=== task
`encode(text, rules)` returns the token numbers of a text. The loop runs as long as there are at least two items. Write one round:

1. Among the pairs that are present, find the one with the lowest rule number.
2. If it has no rule, stop.
3. Otherwise replace it in `ids`.
=== starter
from pairs import count_pairs, join
from textbytes import to_bytes

def encode(text: str, rules: dict[tuple[int, int], int]) -> list[int]:
    ids = to_bytes(text)
    while len(ids) >= 2:
        break
    return ids
=== lines
while len(ids) >= 2 :: One item has no neighbours. Without this guard, `min` on an empty collection crashes on a one-letter message.
break :: Find the candidate with `min(pairs, key=lambda p: rules.get(p, infinity))`. A pair without a rule gets infinity, so it loses to everything. If the winner has no rule, you are done.
=== check
Uses a rule :: encode("ab", {(97, 98): 256}) == [256]
Earliest rule first :: encode("abc", {(98, 99): 256, (97, 98): 257}) == [97, 256] :: `b`+`c` has the lower number, so it wins.
Rules build on rules :: encode("abab", {(97, 98): 256, (256, 256): 257}) == [257]
Nothing to do :: encode("xyz", {}) == [120, 121, 122] and encode("", {}) == []
=== hint
`pair = min(count_pairs(ids), key=lambda p: rules.get(p, float("inf")))`, then `if pair not in rules: break`, then join.
=== solution
from pairs import count_pairs, join
from textbytes import to_bytes

def encode(text: str, rules: dict[tuple[int, int], int]) -> list[int]:
    ids = to_bytes(text)
    while len(ids) >= 2:
        pair = min(count_pairs(ids), key=lambda p: rules.get(p, float("inf")))
        if pair not in rules:
            break
        ids = join(ids, pair, rules[pair])
    return ids
```

## What you have now

You can turn any text into tokens. Try the demo above with *strawberry*: it becomes a few pieces, and the model receives only their numbers. If you ask it how many times the letter `r` occurs, it has to remember how those pieces are spelled, because it cannot see the letters. Notice also that `The` and `the` are different tokens, and that text unlike the training text falls apart into many small pieces.

A model answers in tokens too. So you also need the way back.

```play Why the model cannot spell
select words = strawberry, the request, The Request, 1234567, solicitud :: Pick a text
===
from encoder import encode
from trainer import train
from corpus import TEXT
import view
rules = train(TEXT, 400)
names = {i: bytes([i]) for i in range(256)}
for (a, b), n in rules.items(): names[n] = names[a] + names[b]
ids = encode(words, rules)
view.tokens([names[i].decode("utf-8", "replace") for i in ids])
view.tokens(ids, "What the model receives")
```
