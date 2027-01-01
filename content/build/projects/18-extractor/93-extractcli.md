---
title: The nightly job: one command for everything
stage: The working program
file: cli.py
gives: One command that reads the inbox and leaves a table and a to-do list
prod: A scheduler like cron might run this at two in the morning. It checks the exit code, and nobody gets woken up unless it's something other than 0.
deep: structured-output | observability
---
In the end, a **scheduler** starts your program every night at two. Nobody is watching. So the program has to report clearly what it did, and it must be noticeable when something went wrong.

## What the command does

| Step | Function | Result |
|---|---|---|
| 1. Read all new files | `run_folder` with `extract` | lines in `ledger.jsonl` |
| 2. Load all records | `read_ledger` | tonight's **and** earlier ones |
| 3. Write the table | `to_csv` | `invoices.csv` |
| 4. Write the list | `for_person` | `review.txt` |
| 5. Report | `print` and the exit code | one line, and a number |

`run_folder` expects a function that takes a text. `extract` also needs the model. A `lambda` connects the two: `lambda text: extract(text, model)`.

## A report in one line

```python
count = {"done": 3, "skipped": 40, "failed": 1}
calls = [1, 2, 2]
print(f"{count['done']} read, {count['skipped']} known, {count['failed']} failed. {sum(calls) / max(1, len(calls)):.1f} model calls each.")
```

```output
3 read, 40 known, 1 failed. 1.7 model calls each.
```

`max(1, ...)` prevents a division by zero on a night without new files. The average number of calls is there for a reason. If it rises from 1.2 to 2.5, something about the documents or the model has changed, long before anyone complains.

## The exit code is the alarm

The scheduler does not read the report. It only looks at the exit code. If it is not 0, somebody is informed. So return 1 if any file failed.

```predict
Q: Two of 500 files failed. The program prints that and returns 0. Who finds out?
- The scheduler informs somebody >> It saw a 0, and that means success.
+ Nobody, until someone misses the two invoices >> The report was printed at two in the morning into a log that no one reads.
- The accountants, from the table >> The table shows what is there, not what is missing.
```

```build
=== task
Two lines are wrong:

1. `records` should contain everything from the ledger, not an empty list.
2. The program should return 1 if any file failed, and 0 otherwise.
=== starter
import os
from export import for_person, to_csv
from inbox import read_ledger, run_folder
from invoices import INVOICES, model
from repairing import extract

USAGE = """python run.py demo OUT      try it with the sample invoices
python run.py FOLDER OUT    read every .txt file in FOLDER"""

def write(path: str, text: str) -> None:
    with open(path, "w", encoding="utf-8", newline="") as f:
        f.write(text)

def main(argv: list[str]) -> int:
    if len(argv) != 2:
        print(USAGE)
        return 2
    folder, out = argv
    os.makedirs(out, exist_ok=True)
    if folder == "demo":
        folder = os.path.join(out, "inbox")
        os.makedirs(folder, exist_ok=True)
        for i, (text, _) in enumerate(INVOICES, 1):
            write(os.path.join(folder, f"{i}.txt"), text)
    ledger = os.path.join(out, "ledger.jsonl")
    count = run_folder(folder, lambda text: extract(text, model), ledger)
    records = []
    person = for_person(records)
    write(os.path.join(out, "invoices.csv"), to_csv(records))
    write(os.path.join(out, "review.txt"), "".join(f"{name}: {why}\n" for name, why in person))
    calls = sum(r["calls"] for r in records) / max(1, len(records))
    print(f"{count['done']} read, {count['skipped']} known, {count['failed']} failed. {len(person)} for a person. {calls:.1f} model calls each.")
    return 0
=== lines
return 0 :: Tells the scheduler all is well, while files pile up unread.
records = [] :: The table would hold only headers. The ledger has everything, tonight's and last night's.
=== check
The demo works from start to end :: _demo()[0] == 0
Good invoices are in the table :: _demo()[1].count("\n") == 5
Nothing is added twice :: _demo(2)[1].count("\n") == 5
A failed file raises the alarm :: _bad() == 1
Usage :: main([]) == 2
=== helpers
import tempfile
def _demo(times=1):
    with tempfile.TemporaryDirectory() as d:
        for _ in range(times): c = main(["demo", d])
        with open(os.path.join(d, "invoices.csv"), encoding="utf-8") as f: return c, f.read()
def _bad():
    with tempfile.TemporaryDirectory() as d:
        os.mkdir(os.path.join(d, "in"))
        with open(os.path.join(d, "in", "x.txt"), "w") as f: f.write("???")
        return main([os.path.join(d, "in"), d])
=== hint
`os.makedirs(out, exist_ok=True)` at the start. Write files with `newline=""` so Windows adds no extra line breaks.
=== solution
import os
from export import for_person, to_csv
from inbox import read_ledger, run_folder
from invoices import INVOICES, model
from repairing import extract

USAGE = """python run.py demo OUT      try it with the sample invoices
python run.py FOLDER OUT    read every .txt file in FOLDER"""

def write(path: str, text: str) -> None:
    with open(path, "w", encoding="utf-8", newline="") as f:
        f.write(text)

def main(argv: list[str]) -> int:
    if len(argv) != 2:
        print(USAGE)
        return 2
    folder, out = argv
    os.makedirs(out, exist_ok=True)
    if folder == "demo":
        folder = os.path.join(out, "inbox")
        os.makedirs(folder, exist_ok=True)
        for i, (text, _) in enumerate(INVOICES, 1):
            write(os.path.join(folder, f"{i}.txt"), text)
    ledger = os.path.join(out, "ledger.jsonl")
    count = run_folder(folder, lambda text: extract(text, model), ledger)
    records = read_ledger(ledger)
    person = for_person(records)
    write(os.path.join(out, "invoices.csv"), to_csv(records))
    write(os.path.join(out, "review.txt"), "".join(f"{name}: {why}\n" for name, why in person))
    calls = sum(r["calls"] for r in records) / max(1, len(records))
    print(f"{count['done']} read, {count['skipped']} known, {count['failed']} failed. {len(person)} for a person. {calls:.1f} model calls each.")
    return 1 if count["failed"] else 0
```

## What you have built

A complete pipeline: it reads a folder, checks every value against its source, repairs what it can, leaves the rest to a person, and reports what happened. Try `python run.py demo out` and open the results.

The pattern works far beyond invoices: let the model do the reading, and let ordinary code decide whether to believe it. The next project, **Support message sorter**, asks a related question: how sure does a model have to be before it may decide on its own?
