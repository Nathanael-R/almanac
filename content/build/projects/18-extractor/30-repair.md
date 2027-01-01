---
title: Repair loop: tell the model what was wrong
stage: The parts that do the work
file: repairing.py
gives: Most mistakes fixed by the model itself, with a limit
prod: Libraries like Instructor do this for you with a `max_retries` setting. Keep an eye on how often a repair is needed. If the number jumps, either the documents have changed or the model has.
deep: structured-output#When it fails | reliability#Limits protect you as well
---
Your check finds a date in the wrong format. You could give the invoice to a person, but that would be a waste, because the model can correct this easily, if you tell it what to correct.

## A precise complaint works

"Try again" usually brings the same mistake again. "date: write it as YYYY-MM-DD" does not:

```python
from invoices import INVOICES, model
from parsing import parse
from checking import problems

document = INVOICES[0][0]
first = parse(model(document, ""))
complaint = "; ".join(problems(first, document))
print(first["date"], "->", complaint)
second = parse(model(document, complaint))
print(second["date"], "->", problems(second, document))
```

```output
3 March 2026 -> date: write it as YYYY-MM-DD
2026-03-03 -> []
```

This is a **repair loop**: call, check, complain, call again. `"; ".join(...)` puts all problems into one text, so a single new attempt can fix all of them.

## The loop needs an exit

Some documents cannot be read, and then the model fails every time. After a few attempts, stop, and mark the document for a person. This rule is the most important line of the whole program. Without it, the loop either never ends or writes nonsense into the accounts.

A reply without any JSON is just another problem, not a reason to crash. `parse` raises a `ValueError` for it. You catch that, and its message becomes the next complaint.

```predict
Q: After three attempts there is still a problem. What should `extract` return?
- The last data, as if everything were fine >> Then nobody knows that it was never correct.
+ The last data, marked with `"review": True` >> The person can see how far the model got, and knows that they must look at it.
- Nothing >> Then the invoice is lost without anyone noticing.
```

```build
=== task
`extract(document, model, limit)` returns a dictionary with `data`, `calls` (how many attempts were made) and `review`.

1. Repeat up to `limit` times. Pass all problems of the previous attempt, joined with `"; "`, as the complaint. The first complaint is empty.
2. Parse and check the reply. If `parse` raises a `ValueError`, treat its text as the only problem, and set the data to `None`.
3. Without problems, return at once with `review` set to `False`.
4. After the last attempt, return with `review` set to `True`.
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

## What you have now

Most mistakes disappear without any human work, and the rest reaches a person. Watch how often a repair is needed. If that number suddenly rises, then either the documents or the model has changed.

It feels as if it works well. The next lesson finds out whether that is true.
