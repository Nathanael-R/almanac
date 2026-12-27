---
title: The person's side of it
stage: The working program
file: cli.py
gives: One command for the night, and a short list for the morning
prod: In production, measure how many seconds a human reviewer spends per flagged document: if reviewing and fixing an automated extraction takes just as long as typing the invoice from scratch, the pipeline is not saving time no matter how high its accuracy chart looks.
deep: ai-ux | orchestration
---
An automated document pipeline earns its keep at night, and proves its worth in the morning. The `night` command processes an entire batch of scanned pages while everyone is asleep, automatically clearing clean invoices and routing tricky ones to a human queue with plain-English reasons (such as `"unsure about from"`).

When a reviewer arrives, `list` shows only the documents waiting for attention, and `approve` lets them patch a single field like `from=Dina Ltd` with confidence `1.0` and move it along. Two guardrails keep operations honest: refuse to approve any document that is not actually waiting in the human queue, and make `night` return exit code `1` whenever any document fails so alarms fire before morning.

```build
=== task
`main` knows `night FILE`, where pages are separated by form feeds (`\f`); `demo FILE`, which writes the sample mail; `list`; and `approve ID field=value...`, which puts corrections over the read fields and sets the status `approved`. Only documents that wait for a person can be approved. Exit code 1 for errors **and** when a night has failed documents, 2 for usage.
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
