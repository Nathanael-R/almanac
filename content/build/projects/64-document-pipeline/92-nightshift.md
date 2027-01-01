---
title: The night shift: one bad page stops nobody
stage: The working program
file: nightshift.py
gives: Ten thousand documents in, each handled once, the odd ones set aside
prod: In the morning, the operations team sees three piles: done, needs a person, and failed. Keep an eye on the middle one. People's time usually costs more than the model does.
deep: orchestration | reliability | observability
---
Now you connect all the parts. For each document of the pile:

1. Give it a **name** made from its content. A scan that is sent twice then has the same name.
2. Has it been dealt with already? Then skip it.
3. Count the attempt. Too many? Then put it aside.
4. **Read** and **decide**, as steps with checkpoints.
5. Write down the result.

## A name made from the content

```python
import hashlib

for text in ["INVOICE 1001", "INVOICE 1001", "INVOICE 1002"]:
    print(hashlib.sha256(text.encode()).hexdigest()[:12])
```

```output
5be69b664f05
5be69b664f05
6da4d8990092
```

Why not simply the position in the pile? Because tomorrow, page 1 is a different document. The program would think it had already dealt with it.

## A single bad page

One rule applies the whole night: a single page must never stop the other 9,999. So catch **every** kind of error for each document, and go on:

```python
from collections import Counter

count = Counter()
for page in ["fine", None, "fine"]:
    try:
        page.upper()
    except Exception:
        count["retry"] += 1
        continue
    count["done"] += 1
print(dict(count))
```

```output
{'done': 2, 'retry': 1}
```

Usually, catching everything is a bad habit, because it hides mistakes. Here it is right, since the error is counted, and the document stays marked as unfinished. It gets another chance in the next run. After three tries, it goes on a pile called `failed`. This is the paper version of a [[dead-letter-queue]].

```predict
Q: In the morning, it says: "9,950 automatic, 40 person, 10 failed". Which number do you look at first?
- 9,950, because it is the largest >> It is nice, and there is nothing to do.
+ 10, because nobody else is going to look after these >> The 40 have somebody who works on them. The 10 will be forgotten if nobody asks, and behind each there is a customer.
- 40, because that costs working time >> This is important over the weeks, but nothing is lost there.
```

```build
=== task
Two mistakes are in `work`:

1. The name is made from the position of the pages. Make it from their **text**: join the pages of the document with line breaks.
2. Only one very special error is caught. Every error in a document must lead to `retry`, and the others must go on.
=== starter
import hashlib
from collections import Counter
from checkpoints import run_steps
from review import decide
from splitting import split_documents

CLOSED = {"automatic", "person", "approved", "failed"}

def work(pages: list[str], store, read, most: int = 3) -> Counter:
    count = Counter()
    for doc in split_documents(pages):
        kind = doc["kind"]
        text = str(doc["pages"])
        name = hashlib.sha256(text.encode()).hexdigest()[:12]
        if store.status_of(name) in CLOSED:
            count["skipped"] += 1
            continue
        if store.begin(name, kind) > most:
            store.finish(name, "failed", {"reasons": [f"failed {most} times"], "fields": {}})
            count["failed"] += 1
            continue
        steps = [("read", lambda t: read(kind, t)), ("decide", lambda f: {"fields": f, **decide(kind, f)})]
        try:
            result = run_steps(name, text, steps, store)
        except ZeroDivisionError:
            count["retry"] += 1
            continue
        store.finish(name, result["route"], result)
        count[result["route"]] += 1
    return count
=== lines
except ZeroDivisionError: :: One bad page ends the night for all the others.
str(doc["pages"]) :: The name comes from the position. Tomorrow page 1 is another document, and it is skipped as "done".
=== check
Sorts the morning's mail :: _run() == {"automatic": 2, "person": 3}
The second run does nothing :: _twice() == {"skipped": 5}
A bad page does not stop the others :: _bad()[0] == {"retry": 1, "automatic": 1, "person": 3}
After three tries it is set aside :: _bad()[-1] == {"failed": 1, "skipped": 4}
The person sees why :: any("large amount" in d["reasons"] for _, _, d in _store.listed("person"))
=== helpers
from mailroom import PAGES, read_fields
from stepstore import StepStore
_store = StepStore(); work(PAGES, _store, read_fields)
def _run(): return dict(work(PAGES, StepStore(), read_fields))
def _twice(): s = StepStore(); work(PAGES, s, read_fields); return dict(work(PAGES, s, read_fields))
def _bad():
    def read(k, t):
        if "1001" in t: raise RuntimeError("scanner noise")
        return read_fields(k, t)
    s = StepStore(); return [dict(work(PAGES, s, read)) for _ in range(4)]
=== hint
The second step gets the value of the first one: `("decide", lambda fields: {"fields": fields, **decide(kind, fields)})`.
=== solution
import hashlib
from collections import Counter
from checkpoints import run_steps
from review import decide
from splitting import split_documents

CLOSED = {"automatic", "person", "approved", "failed"}

def work(pages: list[str], store, read, most: int = 3) -> Counter:
    count = Counter()
    for doc in split_documents(pages):
        kind = doc["kind"]
        text = "\n".join(pages[i] for i in doc["pages"])
        name = hashlib.sha256(text.encode()).hexdigest()[:12]
        if store.status_of(name) in CLOSED:
            count["skipped"] += 1
            continue
        if store.begin(name, kind) > most:
            store.finish(name, "failed", {"reasons": [f"failed {most} times"], "fields": {}})
            count["failed"] += 1
            continue
        steps = [("read", lambda t: read(kind, t)), ("decide", lambda f: {"fields": f, **decide(kind, f)})]
        try:
            result = run_steps(name, text, steps, store)
        except Exception:
            count["retry"] += 1
            continue
        store.finish(name, result["route"], result)
        count[result["route"]] += 1
    return count
```

## What you have now

A complete night. Call it a second time, and it does nothing, because everything has been dealt with. If it crashes, call it again. That is the most pleasant property a program for the night can have.

In the morning, the people arrive.
