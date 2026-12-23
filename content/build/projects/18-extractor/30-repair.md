---
title: Send it back once
stage: The parts that do the work
file: repairing.py
gives: Most mistakes fixed by the model itself, and an end to it
prod: Libraries such as Instructor do this for you and call it `max_retries`. Watch how often it happens: a rising repair rate is an early sign that documents or the model changed.
deep: structured-output#When it fails | reliability#Limits protect you as well
---
The model can fix its mistakes if you tell it **what** is wrong. "Try again" gives the same answer. "date: write it as YYYY-MM-DD" gives a better one. That is a **repair loop**, and like every loop it needs a limit.

```build
=== task
Call `model(document, complaint)`, parse, check. With problems, call again with all of them joined by `; ` as the complaint, up to `limit` calls. Return a dictionary with `data`, `calls` and `review`, where `review` is `True` if problems remained.
=== starter
from parsing import parse
from checking import problems

def extract(document: str, model, limit: int = 3) -> dict:
    data = parse(model(document, ""))
    return {"data": data, "calls": 1, "review": False}
=== lines
data = parse( :: `parse` can raise. In a loop, treat "no JSON at all" as one more problem to complain about, not as a crash.
"review": False :: The honest exit. After the limit, a person decides. A pipeline without this path either loops for ever or writes rubbish into the database.
=== check
Fixes the date :: extract(INVOICES[0][0], model)["data"] == INVOICES[0][1]
Admits a missing total :: extract(INVOICES[3][0], model)["data"]["total"] is None
Counts its calls :: extract(INVOICES[0][0], model)["calls"] == 2
Stops, and asks a person :: _stubborn() == (3, True)
Survives a reply without JSON :: extract("x", lambda d, c: "Sorry, no.")["review"] is True
=== helpers
from invoices import INVOICES, model
def _stubborn():
    r = extract(INVOICES[0][0], lambda d, c: '{"supplier": "Globex"}')
    return r["calls"], r["review"]
=== hint
`for calls in range(1, limit + 1):` with `try: data = parse(...); wrong = problems(...)`, `except ValueError as e: data, wrong = None, [str(e)]`. Return when `wrong` is empty.
=== solution
from parsing import parse
from checking import problems

def extract(document: str, model, limit: int = 3) -> dict:
    data, wrong = None, []
    for calls in range(1, limit + 1):
        try:
            data = parse(model(document, "; ".join(wrong)))
            wrong = problems(data, document)
        except ValueError as e:
            data, wrong = None, [str(e)]
        if not wrong:
            return {"data": data, "calls": calls, "review": False}
    return {"data": data, "calls": limit, "review": True}
```
