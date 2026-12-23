---
title: Train it
stage: The parts that do the work
file: trainer.py
gives: A list of merge rules learned from text
prod: Real tokenizers learn 50,000 to 250,000 rules from many gigabytes, once. The result ships with the model as a file, often `tokenizer.json`. Change it and the model reads nonsense.
deep: tokens#Train a small tokenizer
---
"Training" sounds big. For a tokenizer it is a loop: count, take the winner, join, repeat until the [[vocabulary]] is as large as you want. There is no neural network here.

```build
=== task
Return the rules as a dictionary: pair → new number. New numbers start at 256, right after the bytes. Stop early when no pair appears at least twice.
=== starter
from pairs import count_pairs, join
from textbytes import to_bytes

def train(text: str, vocab_size: int) -> dict[tuple[int, int], int]:
    ids, rules = to_bytes(text), {}
    for new_id in range(256, vocab_size):
        pass
    return rules
=== lines
rules = :: The **order** in this dictionary matters as much as its contents. Rule 300 may build on rule 256, so it can only be used after it.
range(256, vocab_size) :: `vocab_size` is a trade. Larger means fewer tokens per page, so faster and cheaper. It also means more rare tokens the model hardly saw in training. Current models use 100,000 to 250,000.
pass :: Four short lines: count, stop if nothing repeats, store the rule, join. The second round then sees the result of the first, which is how `t`+`h` grows into `the`.
=== check
Learns the commonest first :: list(train("ababab", 257)) == [(97, 98)]
Builds on earlier rules :: list(train("abababab", 258))[1] == (256, 256) :: Join inside the loop, and count again each time.
Numbers start at 256 :: list(train("aaaa bbbb aaaa", 259).values())[0] == 256
Stops when nothing repeats :: train("abcdef", 300) == {} :: `if n < 2: break`
=== hint
`pair, n = count_pairs(ids).most_common(1)[0]`. Guard against an empty Counter: `if not pairs: break`.
=== solution
from pairs import count_pairs, join
from textbytes import to_bytes

def train(text: str, vocab_size: int) -> dict[tuple[int, int], int]:
    ids, rules = to_bytes(text), {}
    for new_id in range(256, vocab_size):
        pairs = count_pairs(ids)
        if not pairs:
            break
        pair, n = pairs.most_common(1)[0]
        if n < 2:
            break
        rules[pair] = new_id
        ids = join(ids, pair, new_id)
    return rules
```

```play Watch the pieces grow
look :: Drag slowly. Which pieces appear first, and why those?
range rounds = 0 150 10 30 :: Rules learned
===
from trainer import train
from pairs import join
from corpus import TEXT
import view
rules = train(TEXT, 256 + rounds)
names = {i: bytes([i]) for i in range(256)}
for (a, b), n in rules.items(): names[n] = names[a] + names[b]
ids = list(TEXT[:88].encode())
for pair, n in rules.items(): ids = join(ids, pair, n)
view.tokens([names[i].decode("utf-8", "replace") for i in ids])
view.figures([("Tokens in this line", len(ids)), ("Longest piece", max((names[n].decode("utf-8", "replace") for n in rules.values()), key=len, default="none"))])
```

```work Ines, data
"Can we add our product names to the [[tokenizer]] so the model understands them?"
- "Yes, retrain the tokenizer." >> Then every number means something else, and the model was trained on the old numbers. It would be reading a different alphabet.
+ "No need. Rare names just become several tokens. Put a short explanation in the prompt." >> The number of pieces costs a little. Not knowing what the product *is* costs more, and context fixes that.
- "Rare words can't be read at all." >> They can. Byte pieces cover everything, so nothing is unknown.
```
