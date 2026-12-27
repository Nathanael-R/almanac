---
title: The whole night, without anybody watching
stage: The working program
file: nightshift.py
gives: Ten thousand documents in, each handled once, the odd ones set aside
prod: In the morning, the operations team sees three piles: done, needs a person, and failed. Keep an eye on the middle one. People's time usually costs more than the model does.
deep: orchestration | reliability | observability
---
Split, read, decide, file. Every document gets a name made from its **content**, so the same scan sent twice is one document.

And one rule for the night: a single bad page may never stop the other 9,999. After three tries it goes to a pile called **failed**, which is the [[dead-letter-queue]] of paper.

```build
=== task
`work(pages, store, read, most)` splits the pages and handles each document: skip it if its status is `automatic`, `person`, `approved` or `failed`. Count the try with `begin`; more than `most` tries → `failed`. Run the steps `read` and `decide` with `run_steps`. Finish with the route as status, and with `fields` and `reasons` as detail. If a step raises, leave it as `working` for the next run and go on. Return a `Counter` of what happened (`skipped` and `retry` included).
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
