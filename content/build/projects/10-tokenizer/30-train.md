---
title: Train the tokenizer: learn a list of merges
stage: The parts that do the work
file: trainer.py
gives: A list of merge rules learned from text
prod: Real tokenizers learn 50,000 to 250,000 merges from gigabytes of text. They do it once, and the result ships with the model, often as `tokenizer.json`. Swap in a different file and the model sees gibberish.
deep: tokens#Train a small tokenizer
---
You have one merge. **Training** a tokenizer means doing that merge again and again, and writing down each one. No neural network is involved, only a loop.

## What a round looks like

1. Count all pairs of neighbours.
2. Take the most common one.
3. Give it the next free number, and write down the **rule** "this pair becomes this number".
4. Replace the pair in the text, and start again with the shorter list.

The bytes use the numbers 0 to 255, so the first new number is 256.

Step 4 is what makes it powerful. The new numbers can form pairs too, so pieces grow. Follow the text `ababab ab`:

```python
from pairs import count_pairs, join

ids = list("ababab ab".encode())
for new_id in [256, 257]:
    pair, times = count_pairs(ids).most_common(1)[0]
    ids = join(ids, pair, new_id)
    print(f"{pair} occurs {times} times -> {new_id}. Now: {ids}")
```

```output
(97, 98) occurs 4 times -> 256. Now: [256, 256, 256, 32, 256]
(256, 256) occurs 2 times -> 257. Now: [257, 256, 32, 256]
```

In the first round `a` (97) and `b` (98) become 256. In the second round 256 stands next to another 256, and the pair of them becomes 257. In English text, `t` and `h` become `th`, and later `th` and `e` become `the`.

`most_common(1)` gives a list with one pair-and-count inside, so `[0]` takes that out.

## The order of the rules matters

Rule 257 is built from rule 256. Nobody can apply it before 256 has been applied. That is why the rules are kept in the order they were learned. A Python dictionary remembers the order in which you put things in, so it can store them: the pair is the key, the new number is the value.

## When to stop

All numbers together, the 256 bytes and the merges, are the **[[vocabulary]]**. Its size is your choice. A larger one gives fewer tokens per page, but also more rare tokens that a model hardly sees in training. Current models use about 100,000 to 250,000.

Training also ends early if no pair occurs at least twice, because then merging saves nothing. `break` leaves a loop at once.

```predict
Q: You train with `vocab_size = 300`. How many merge rules can you get at most?
- 300 >> The vocabulary also contains the bytes, and those need no rule.
+ 44 >> 300 minus the 256 bytes. It may be fewer, if nothing repeats any more.
- 256 >> That is the number of bytes you start with.
```

```build
=== task
`train(text, vocab_size)` returns the rules as a dictionary: pair → new number. The loop over the new numbers is there. Fill it with the steps from the lesson:

1. Count the pairs. If there are none, stop.
2. Take the most common pair. If it occurs fewer than 2 times, stop.
3. Store the rule, then replace the pair in `ids`.
=== starter
from pairs import count_pairs, join
from textbytes import to_bytes

def train(text: str, vocab_size: int) -> dict[tuple[int, int], int]:
    ids, rules = to_bytes(text), {}
    for new_id in range(256, vocab_size):
        pass
    return rules
=== lines
rules = :: Pair → new number, in the order you learn them.
range(256, vocab_size) :: Goes from 256 up to, but not including, `vocab_size`. Each round uses the next number.
pass :: `pass` means "do nothing". Replace it with the steps of one round. The next round then starts from the shorter `ids`.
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

## What you have now

You have learned rules from a text. In real projects this happens once, on gigabytes of text, and the result is delivered with the model. If you exchange the rules later, all numbers mean something else and the model reads nonsense.

Next you use the rules on a text they have never seen.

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
