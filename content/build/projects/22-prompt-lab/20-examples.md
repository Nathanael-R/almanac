---
title: Show, don't explain
stage: The parts that do the work
file: fewshot.py
gives: The right examples for each question
prod: This is called **dynamic few-shot**. Teams with lots of examples keep them in a vector database and fetch the closest few for each request. Using the same examples every time is cheaper, because the start of the prompt can be cached.
deep: prompting#Examples teach more than you intend | embeddings#Other uses
---
Asking without examples is called **zero-shot**. Adding a few is [[few-shot]]. Your company says `FAULT`, and the model says "Product complaint". You could explain your six labels in a page of text, or show one example of each.

Examples teach everything about themselves: the labels, the length, the tone, and also what you did not intend. Five examples with the same label teach the model to give that label.

```build
=== task
From `pool`, a list of `(text, label)`, pick `k` examples for `text`. First the best match of **each** label, then the best of the rest until there are `k`. Return them sorted so that the **best match comes last**. `format_examples` writes `Message: …` and `Label: …` on two lines per example, with an empty line between examples.
=== starter
import re

def shared_words(a: str, b: str) -> int:
    return len(set(re.findall(r"\w+", a.lower())) & set(re.findall(r"\w+", b.lower())))

def pick_examples(pool: list[tuple[str, str]], text: str, k: int = 3) -> list[tuple[str, str]]:
    def score(example):
        return shared_words(example[0], text)
    ranked = sorted(pool, key=score, reverse=True)
    picked = []
    picked += [e for e in ranked if e not in picked]
    return sorted(picked[:k], key=score, reverse=True)

def format_examples(examples: list[tuple[str, str]]) -> str:
    return "\n\n".join(f"Message: {text}\nLabel: {label}" for text, label in examples)
=== lines
picked = [] :: Without this, all examples may carry the same label. The model then learns that the answer is always `DELIVERY`.
return sorted(picked[:k], key=score, reverse=True) :: The best example is now the farthest from the question. What stands last has the most influence.
=== check
One example for every label :: {l for _, l in pick_examples(POOL, "My parcel is late", 3)} == {"DELIVERY", "SIZE", "FAULT"}
The closest stands last :: pick_examples(POOL, "the shoes are too small", 3)[-1] == ("The shoes are too small", "SIZE")
Never more than asked for :: len(pick_examples(POOL, "x", 4)) == 4 and len(set(pick_examples(POOL, "x", 4))) == 4
Written in one fixed form :: format_examples([("a", "X"), ("b", "Y")]) == "Message: a\nLabel: X\n\nMessage: b\nLabel: Y"
The model now uses your labels :: ask(format_examples(pick_examples(POOL, MESSAGES[2][0], 3)) + "\n\nMessage: " + MESSAGES[2][0]) == "FAULT"
=== helpers
from pupil import POOL, MESSAGES, ask
=== hint
`ranked` is the pool sorted by `score`, best first. The first entry with a certain label is the best of that label.
=== solution
import re

def shared_words(a: str, b: str) -> int:
    return len(set(re.findall(r"\w+", a.lower())) & set(re.findall(r"\w+", b.lower())))

def pick_examples(pool: list[tuple[str, str]], text: str, k: int = 3) -> list[tuple[str, str]]:
    def score(example):
        return shared_words(example[0], text)
    ranked = sorted(pool, key=score, reverse=True)
    picked = []
    for label in dict.fromkeys(l for _, l in pool):
        picked.append(next(e for e in ranked if e[1] == label))
    picked += [e for e in ranked if e not in picked]
    return sorted(picked[:k], key=score)

def format_examples(examples: list[tuple[str, str]]) -> str:
    return "\n\n".join(f"Message: {text}\nLabel: {label}" for text, label in examples)
```

```play From no example to six
look :: Zero examples give sensible words that your program cannot use. How many are enough?
range k = 0 6 1 0 :: Examples in the prompt
===
from fewshot import pick_examples, format_examples
from pupil import POOL, MESSAGES, ask, tokens
import view
rows, cost = [], 0
for text, right in MESSAGES:
    p = (format_examples(pick_examples(POOL, text, int(k))) + "\n\n" if k else "") + f"Message: {text}"
    got = ask(p); cost += tokens(p); rows.append([text, got, "yes" if got == right else "no"])
view.figures([("Usable labels", f"{sum(r[2] == 'yes' for r in rows)} of {len(rows)}"), ("Tokens sent", cost)])
view.table(["Message", "Model says", "Your label?"], rows)
```

```work Tomi, product
"The model labels everything as DELIVERY since yesterday. I only added more examples!"
- "Then the model got worse overnight." >> The prompt changed yesterday. Look at your own change first.
+ "Which labels did the new examples have? If they are all DELIVERY, the prompt teaches it that." >> Balance the labels, then run the test set again before you ship it.
- "Delete all examples." >> Then you are back to labels that your program does not know.
```
