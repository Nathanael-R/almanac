---
title: The nightly job
stage: The working program
file: cli.py
gives: One command that reads the inbox and leaves a table and a to-do list
prod: A scheduler like cron might run this at two in the morning. It checks the exit code, and nobody gets woken up unless it's something other than 0.
deep: structured-output | observability
---
A job without a person watching must report well: what it did, what it cost and what needs attention. The number of model calls is in there on purpose. When it rises, something about the documents or the model has changed, long before anybody complains.

```build
=== task
`main([FOLDER, OUT])` runs the folder with your `extract` and the ledger `OUT/ledger.jsonl`, writes `OUT/invoices.csv` and `OUT/review.txt`, and prints counts and the average calls per document. Return 1 if any file failed, 2 for wrong usage, else 0. `main(["demo", OUT])` first writes the sample invoices to `OUT/inbox`.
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
