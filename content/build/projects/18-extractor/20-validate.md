---
title: Valid is not correct
stage: The parts that do the work
file: checking.py
gives: Wrong amounts stopped before anybody pays them
prod: A **schema** (Pydantic, Zod or JSON Schema) checks that the data has the right shape. It can't tell you whether the total matches the invoice. That's a **business rule**, and you have to write it yourself.
deep: structured-output#Valid is not correct | structured-output#Designing a schema that helps
---
Getting clean JSON back from a model feels like crossing the finish line, yet valid JSON can still be dangerously wrong. Suppose an invoice says *"Total: see attached schedule"*, and your schema insists that `total` must be a number. Eager to please, the model calmly outputs `{"total": 100.0}`, a completely invented figure that passes every type check in the book.

That is why extraction always needs two layers of checking. First, check the **shape** (is the date formatted as `YYYY-MM-DD`, is the total a number or `None`?). Second, check that every extracted fact is actually **grounded in the source document**, and report every issue at once so a single retry can fix them all together.

```build
=== task
Return a list of problems, each starting with the field's name. Date: `YYYY-MM-DD` or `None`. Total: a number or `None`, and if it is a number, it must appear in the document. Supplier: must appear in the document.
=== starter
import re

def problems(data: dict, document: str) -> list[str]:
    found = []
    if not isinstance(data.get("total"), float):
        found.append("total: must be a number")
    return found
=== lines
isinstance(data.get("total"), float) :: This forces the model to invent. A document without a total needs a legal way to say so: `None`. "Allow null" is the cheapest protection against made-up fields.
return found :: Return **all** problems, not the first. The repair step sends them back, and one round trip should fix everything. Write them as you would to a colleague: field, then what is wrong.
=== check
A good record passes :: problems(INVOICES[0][1], INVOICES[0][0]) == []
Missing is allowed :: problems(INVOICES[3][1], INVOICES[3][0]) == []
Invented total :: _first({"total": 100.0}, 3) == ["total"] :: `f"{total:.2f}"` must be in the document.
Wrong date format :: _first({"date": "3 March 2026"}, 0) == ["date"] :: `re.fullmatch(r"\d{4}-\d{2}-\d{2}", ...)`
Invented supplier :: _first({"supplier": "Globex"}, 0) == ["supplier"]
Text instead of a number :: _first({"total": "92.50"}, 0) == ["total"]
=== helpers
from invoices import INVOICES
def _first(change, i): return [p.split(":")[0] for p in problems({**INVOICES[i][1], **change}, INVOICES[i][0])]
=== hint
`total = data.get("total")`. Three cases: `None` is fine, not a number is a problem, a number whose `f"{total:.2f}"` is not in the document is a problem.
=== solution
import re

def problems(data: dict, document: str) -> list[str]:
    found = []
    total, date, supplier = data.get("total"), data.get("date"), data.get("supplier")
    if total is not None:
        if not isinstance(total, (int, float)):
            found.append("total: must be a number or null")
        elif f"{total:.2f}" not in document:
            found.append("total: this amount is not in the document, use null if there is none")
    if date is not None and not re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(date)):
        found.append("date: write it as YYYY-MM-DD")
    if not supplier or supplier not in document:
        found.append("supplier: this name is not in the document")
    return found
```
