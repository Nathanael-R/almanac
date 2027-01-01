---
title: Few-shot: teach the model with examples
stage: The parts that do the work
file: fewshot.py
gives: The right examples for each question
prod: This is called **dynamic few-shot**. Teams with lots of examples keep them in a vector database and fetch the closest few for each request. Using the same examples every time is cheaper, because the start of the prompt can be cached.
deep: prompting#Examples teach more than you intend | embeddings#Other uses
---
Your shop has three labels for messages: DELIVERY, SIZE and FAULT. You ask the model to label one, and it answers with a word of its own:

```python
from pupil import ask

print(ask("Message: The zip broke after one day"))
print(ask("""Message: The parcel is a week late
Label: DELIVERY

Message: The handle broke on day one
Label: FAULT

Message: The zip broke after one day"""))
```

```output
Product complaint
FAULT
```

"Product complaint" makes sense, but your program does not know that label. In the second prompt, two examples show what you mean. Asking without examples is called **zero-shot**, and with a few examples it is [[few-shot]].

## Examples teach more than you intend

The model copies everything: the labels, the length, the tone, and even accidents. If all your examples have the label DELIVERY, it learns that the answer is always DELIVERY. So there should be **at least one example of each label**.

If you have hundreds of examples, you cannot show all of them each time. Choose the ones that fit the question. And since the end of a prompt has the most influence, put the **best** match last.

## Measure how well an example fits

Here it is enough to count common words. A `set` contains each word once, and `&` gives what two sets share:

```python
import re

a = set(re.findall(r"\w+", "The shoes are too small".lower()))
b = set(re.findall(r"\w+", "These shoes are small".lower()))
print(sorted(a & b), len(a & b))
```

```output
['are', 'shoes', 'small'] 3
```

`\w+` finds each run of letters and digits, that is, each word. In a real system you would compare embeddings instead, as in the message sorter.

One more tool: `next(...)` gives the **first** item that fits a condition. In a list that is sorted with the best first, this is the best one:

```python
ranked = [("late again", "DELIVERY"), ("it broke", "FAULT"), ("too late", "DELIVERY")]
print(next(e for e in ranked if e[1] == "FAULT"))
print(list(dict.fromkeys(label for _, label in ranked)))
```

```output
('it broke', 'FAULT')
['DELIVERY', 'FAULT']
```

`dict.fromkeys` removes duplicates and keeps the order.

```predict
Q: You add five new examples, all with the label DELIVERY. What will probably happen?
- The model gets better at everything >> Only the variety of examples helps with everything.
+ It says DELIVERY too often >> Five examples in a row with the same answer teach that this is the usual answer.
- Nothing, because models ignore repetitions >> On the contrary, repetition is a strong signal.
```

```build
=== task
`pick_examples(pool, text, k)` chooses `k` examples from a list of `(text, label)` pairs. Two things are missing:

1. Begin with the best match for **each** label. `ranked` is already sorted with the best first. Put these into `picked` before the rest is added.
2. Return the chosen examples with the best match **last**.

`format_examples` is finished. It writes the examples as text.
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

## What you have now

The model answers with the labels your program knows, and every question gets the examples that fit it best. Choosing them anew for each question is called **dynamic few-shot**.

Examples help when the model has to know *how* to answer. They do not help if the question itself is hard. For that, the model needs room to work.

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
