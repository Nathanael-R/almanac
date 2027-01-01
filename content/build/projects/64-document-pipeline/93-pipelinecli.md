---
title: The morning list: the person's side
stage: The working program
file: cli.py
gives: One command for the night, and a short list for the morning
prod: Time how long a person spends on each flagged document. If checking and fixing it takes as long as typing it in from scratch, you haven't saved anything, however good the accuracy looks.
deep: ai-ux | orchestration
---
The program has worked through the night. Now somebody sits down with a coffee, and wants to see what is left for them: which documents, and **why**. Then they correct a value, and let the document through.

| Command | What it does |
|---|---|
| `demo FILE` | writes a sample pile |
| `night FILE` | works through it |
| `list` | what is waiting for a person, with reasons |
| `approve ID from="Dina Ltd"` | corrects a field and lets it through |

## Take the command apart

With `match`, Python compares a list with patterns, and gives the parts names. `*rest` takes everything that is left:

```python
for argv in [["list"], ["approve", "a1b2", "from=Dina Ltd"], ["dance"]]:
    match argv:
        case ["list"]:
            print("show the list")
        case ["approve", doc, *rest]:
            print("approve", doc, "with", [r.partition("=") for r in rest])
        case _:
            print("show the usage")
```

```output
show the list
approve a1b2 with [('from', '=', 'Dina Ltd')]
show the usage
```

`partition` cuts at the first `=` and also returns the sign. If it is missing, the middle is empty, and you can complain.

## Two safeguards

**Approve only what is waiting.** If somebody mistypes the ID, it must not say "Approved". The same goes for an invoice that has already been paid.

**Make noise about failures.** The night is started by another program, and nobody is watching. This program sees only the exit code: 0 for good, anything else for not good. If `night` returned 0 although ten documents had failed, nobody would hear about it.

```python
from collections import Counter

count = Counter(automatic=2, person=3)
print(1 if count["failed"] else 0)
```

```output
0
```

A `Counter` returns 0 for something that it has never counted, and does not raise an error.

```predict
Q: Checking a document takes a person 90 seconds on average. Typing it in completely takes 100. What do you conclude?
- The project was worth it, 10% faster >> With all the costs of the system, hardly.
+ The list does not help them enough >> Perhaps the reasons are unclear, or they have to look for the scan first. Sit beside them for an hour. Accuracy alone says nothing about the time that is saved.
- People are too slow >> They are doing what the screen makes them do.
```

```build
=== task
1. `approve` accepts everything. Raise a `ValueError` if the document is not among those waiting.
2. `night` must return 1 if documents have failed.
=== starter
from mailroom import PAGES, read_fields
from nightshift import work
from stepstore import StepStore

USAGE = """python run.py demo FILE                   write a sample file of scans
python run.py night FILE                  handle all documents in it
python run.py list                        what waits for a person, and why
python run.py approve ID [field=value]    correct it and let it through"""

def approve(store, doc: str, corrections: list[str]) -> None:
    waiting = {d: detail for d, _, detail in store.listed("person")}
    if False:
        raise ValueError(f"No document {doc} is waiting for a person")
    detail = waiting[doc]
    for part in corrections:
        field, sign, value = part.partition("=")
        if not sign:
            raise ValueError(f"Write corrections as field=value, not {part}")
        detail["fields"][field] = [value, 1.0]
    store.finish(doc, "approved", detail)

def main(argv: list[str]) -> int:
    store = StepStore("night.db")
    try:
        match argv:
            case ["demo", path]:
                with open(path, "w", encoding="utf-8") as f:
                    f.write("\f".join(PAGES))
                print(f"{len(PAGES)} pages in {path}")
            case ["night", path]:
                with open(path, encoding="utf-8") as f:
                    count = work(f.read().split("\f"), store, read_fields)
                print(", ".join(f"{n} {what}" for what, n in sorted(count.items())))
                return 0
            case ["list"]:
                for doc, kind, detail in store.listed("person"):
                    print(f"{doc}  {kind}  {'; '.join(detail['reasons'])}")
            case ["approve", doc, *corrections]:
                approve(store, doc, corrections)
                print("Approved.")
            case _:
                print(USAGE)
                return 2
    except (OSError, ValueError) as e:
        print(f"Error: {e}")
        return 1
    finally:
        store.db.close()
    return 0
=== lines
if False: :: Approves a document that does not exist, or one that was already paid.
return 0 :: Nobody hears about the pile of failed documents.
=== check
A night and its list :: _run(["demo", "m.txt"], ["night", "m.txt"], ["list"])[2][1].count("\n") == 3
Correct and approve :: _approve()[0] == [0, 1] and _approve()[1].count("\n") == 2
The correction is kept :: _kept() == "Dina Ltd"
Codes :: [c for c, _ in _run([], ["night", "nope"], ["approve", "xyz"])] == [2, 1, 1]
=== helpers
import contextlib, io, os, tempfile
def _run(*calls):
    here, out, d = os.getcwd(), [], tempfile.mkdtemp()
    os.chdir(d)
    try:
        for a in calls:
            a = a(out) if callable(a) else a
            b = io.StringIO()
            with contextlib.redirect_stdout(b): c = main(a)
            out.append((c, b.getvalue()))
        _run.docs = StepStore("night.db").listed("approved")
    finally: os.chdir(here)
    return out
def _id(out): return next(l.split()[0] for l in out[2][1].splitlines() if "unsure about from" in l)
def _flow(): return _run(["demo", "m.txt"], ["night", "m.txt"], ["list"], lambda o: ["approve", _id(o), "from=Dina Ltd"], lambda o: ["approve", _id(o)], ["list"])
def _approve(): o = _flow(); return [o[3][0], o[4][0]], o[5][1]
def _kept(): _flow(); return _run.docs[0][2]["fields"]["from"][0]
=== hint
A field is a pair of value and confidence. A person's correction has confidence 1.
=== solution
from mailroom import PAGES, read_fields
from nightshift import work
from stepstore import StepStore

USAGE = """python run.py demo FILE                   write a sample file of scans
python run.py night FILE                  handle all documents in it
python run.py list                        what waits for a person, and why
python run.py approve ID [field=value]    correct it and let it through"""

def approve(store, doc: str, corrections: list[str]) -> None:
    waiting = {d: detail for d, _, detail in store.listed("person")}
    if doc not in waiting:
        raise ValueError(f"No document {doc} is waiting for a person")
    detail = waiting[doc]
    for part in corrections:
        field, sign, value = part.partition("=")
        if not sign:
            raise ValueError(f"Write corrections as field=value, not {part}")
        detail["fields"][field] = [value, 1.0]
    store.finish(doc, "approved", detail)

def main(argv: list[str]) -> int:
    store = StepStore("night.db")
    try:
        match argv:
            case ["demo", path]:
                with open(path, "w", encoding="utf-8") as f:
                    f.write("\f".join(PAGES))
                print(f"{len(PAGES)} pages in {path}")
            case ["night", path]:
                with open(path, encoding="utf-8") as f:
                    count = work(f.read().split("\f"), store, read_fields)
                print(", ".join(f"{n} {what}" for what, n in sorted(count.items())))
                return 1 if count["failed"] else 0
            case ["list"]:
                for doc, kind, detail in store.listed("person"):
                    print(f"{doc}  {kind}  {'; '.join(detail['reasons'])}")
            case ["approve", doc, *corrections]:
                approve(store, doc, corrections)
                print("Approved.")
            case _:
                print(USAGE)
                return 2
    except (OSError, ValueError) as e:
        print(f"Error: {e}")
        return 1
    finally:
        store.db.close()
    return 0
```

## What you have built

A factory for documents. It separates a pile, reads each document once, survives crashes, shows people only what is doubtful, and says so when something is left over. Download the project, and try it: first `demo`, then `night`, then `list`.

If you want to go further, count which **reason** occurs most often in the list. Often a single supplier with a strange layout causes half of the work.

Here, every document went the same way. In the next project, **A team of research agents**, nobody knows the way in advance, and a plan has to be made first.
