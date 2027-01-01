---
title: The training file, and a look inside it
stage: The working program
file: trainfile.py
gives: A training file that a provider accepts, and a report that says what is in it
prod: When fine-tuning goes badly, the data is usually to blame. Test questions got into the training file, or customers' phone numbers did, or half the rows teach the same standard reply.
deep: datasets | fine-tuning | privacy-and-governance
---
If you have a provider do the training, you upload a file. One line for each conversation, each line a small piece of JSON:

```python
from tickets import ROWS
from trainfile import write_rows

print(write_rows(ROWS[2:4], "Be kind and brief."), end="")
```

```output
{"messages": [{"role": "system", "content": "Be kind and brief."}, {"role": "user", "content": "Reset my password"}, {"role": "assistant", "content": "Done. The link is in your inbox."}]}
{"messages": [{"role": "system", "content": "Be kind and brief."}, {"role": "user", "content": "Where is my parcel?"}, {"role": "assistant", "content": "It arrives tomorrow."}]}
```

This format is called JSONL. Writing it takes five minutes. What matters is the **report** beside it. Once a model has been trained, you cannot open it up and look at what it has learned. So you look before.

## Four questions to the data

**1. Has a test question got in?** Again compare only letters and digits. You have split the data already, but check it anyway. Somebody may have added rows by hand.

**2. Is private data in it?** Mail addresses, phone numbers. A model can repeat what it has seen, to complete strangers:

```python
import re

PRIVATE = re.compile(r"[\w.+-]+@[\w-]+\.\w+|(?:\d[ -]?){9,}")
for text in ["Mail ada@example.com", "Call 0801 234 5678", "Order 1234"]:
    print(bool(PRIVATE.search(text)), "|", text)
```

```output
True | Mail ada@example.com
True | Call 0801 234 5678
False | Order 1234
```

```predict
Q: Somebody checks only the customers' questions for private data, since the answers were written by your own team. What is missing?
- Nothing, the team knows the rules >> "I have sent it to ada@example.com." Who wrote this?
+ The answers, and those are what the model learns to say >> The questions are only read. The answers are what it practises. Private data is even worse there.
- The names of the files >> They are not in the training.
```

**3. Is one answer too frequent?** If 60% of the answers are "Done. What else can I do?", the model learns to say exactly that, always:

```python
from collections import Counter

answers = Counter(["Done.", "Done.", "Tomorrow.", "Done."])
print(answers.most_common(1), max(answers.values()) / 4)
```

```output
[('Done.', 3)] 0.75
```

**4. How many rows and customers are there?** With twenty rows from two customers, you do not need to begin at all.

```build
=== task
The report overlooks two things:

1. `bare` returns the text unchanged. Reduce it to letters and digits in lower case.
2. `private` looks only at the questions. Check the question and the answer.
=== starter
import json, re
from collections import Counter

PRIVATE = re.compile(r"[\w.+-]+@[\w-]+\.\w+|(?:\d[ -]?){9,}")

def bare(text: str) -> str:
    return text

def write_rows(rows: list[dict], system: str) -> str:
    out = []
    for r in rows:
        messages = [{"role": "system", "content": system}, {"role": "user", "content": r["prompt"]}, {"role": "assistant", "content": r["answer"]}]
        out.append(json.dumps({"messages": messages}, ensure_ascii=False) + "\n")
    return "".join(out)

def inspect_rows(train: list[dict], test: list[dict]) -> dict:
    learned = {bare(r["prompt"]) for r in train}
    answers = Counter(r["answer"] for r in train)
    return {
        "rows": len(train),
        "customers": len({r["customer"] for r in train}),
        "leaked": sum(bare(r["prompt"]) in learned for r in test),
        "private": [r["prompt"] for r in train if PRIVATE.search(r["prompt"])],
        "top_answer": max(answers.values(), default=0) / max(1, len(train)),
    }
=== lines
return text :: "Reset my password" and "reset my PASSWORD" look different, so the leak stays hidden.
r["prompt"] :: Answers contain private data too, and those are the very words the model learns to say.
=== check
One line per row, three messages :: [m["role"] for m in json.loads(write_rows(ROWS[:1], "Be kind.").splitlines()[0])["messages"]] == ["system", "user", "assistant"]
Letters stay readable :: "é" in write_rows([_row("Café?")], "s")
Finds a leak in disguise :: inspect_rows([_row("Reset my password!")], [_row("reset my PASSWORD")])["leaked"] == 1
Your own split does not leak :: inspect_rows(*split_rows(ROWS))["leaked"] == 0
Finds private data :: inspect_rows([_row("a"), _row("b", "Mail ada@example.com"), _row("c", "Call 0801 234 5678")], [])["private"] == ["b", "c"]
Sees one answer dominating :: inspect_rows([_row("a"), _row("b"), _row("c", "no")], [])["top_answer"] == 2 / 3
=== helpers
from dataset import split_rows
from tickets import ROWS
def _row(p, a="ok"): return {"customer": "x", "prompt": p, "answer": a}
=== hint
`re.search(r"[\w.+-]+@[\w-]+\.\w+|(?:\d[ -]?){9,}", text)` finds both kinds.
=== solution
import json, re
from collections import Counter

PRIVATE = re.compile(r"[\w.+-]+@[\w-]+\.\w+|(?:\d[ -]?){9,}")

def bare(text: str) -> str:
    return "".join(c for c in text.lower() if c.isalnum())

def write_rows(rows: list[dict], system: str) -> str:
    out = []
    for r in rows:
        messages = [{"role": "system", "content": system}, {"role": "user", "content": r["prompt"]}, {"role": "assistant", "content": r["answer"]}]
        out.append(json.dumps({"messages": messages}, ensure_ascii=False) + "\n")
    return "".join(out)

def inspect_rows(train: list[dict], test: list[dict]) -> dict:
    learned = {bare(r["prompt"]) for r in train}
    answers = Counter(r["answer"] for r in train)
    return {
        "rows": len(train),
        "customers": len({r["customer"] for r in train}),
        "leaked": sum(bare(r["prompt"]) in learned for r in test),
        "private": [r["prompt"] for r in train if PRIVATE.search(f"{r['prompt']} {r['answer']}")],
        "top_answer": max(answers.values(), default=0) / max(1, len(train)),
    }
```

## What you have now

A file that a provider accepts, and a report that says whether you should upload it. If a training goes wrong, the data is almost always the reason. An hour with this report saves weeks.

After the training, there is a new model. And next month another one.
