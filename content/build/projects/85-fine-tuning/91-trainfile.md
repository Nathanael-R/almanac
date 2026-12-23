---
title: The file you would really upload
stage: The working program
file: trainfile.py
gives: A training file that a provider accepts, and a report that says what is in it
prod: Most failed fine-tunings fail here: test questions among the training rows, private data in the answers, or half of the rows teaching one phrase.
deep: datasets | fine-tuning | privacy-and-governance
---
Providers want one JSON object per line, each with a list of messages. Writing it is easy. The report next to it is what matters, because after training you cannot look inside the model and see what it learned.

```build
=== task
`write_rows(rows, system)` returns the text: `{"messages": [system, user, assistant]}` per line. `inspect_rows(train, test)` returns `{"rows", "customers", "leaked", "private", "top_answer"}`: `leaked` is the number of test prompts that also appear in training (compare letters and digits only, in lower case); `private` lists the prompts where prompt or answer has an email address or 9 or more digits; `top_answer` is the share of the most common answer.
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
