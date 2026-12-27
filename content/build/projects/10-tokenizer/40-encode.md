---
title: Encode new text
stage: The parts that do the work
file: encoder.py
gives: Text in, token numbers out, exactly like a real tokenizer
prod: `tiktoken.encode(text)` runs this exact earliest-merge-first algorithm in Rust at over a million tokens a second. Always count tokens with the target model's exact tokenizer: guessing with `len(text) / 4` or reusing another model's tokenizer causes surprise context-overflow errors and mispriced cost estimates.
deep: tokens#What tokens explain
---
Training made the rules. **Encoding** applies them to text it has never seen. The order is what people get wrong: not the commonest pair *in this text*, but the pair whose rule was learned **first**.

```build
=== task
Keep applying rules until none fits. In each round, use the rule with the lowest number among the pairs that are present.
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

The model gets only the numbers. Asked how many `r`s are in *strawberry*, it has to remember the spelling of pieces it never sees as letters. Notice also that `The` and `the` are different tokens, and that text unlike the training text falls apart into many pieces.
