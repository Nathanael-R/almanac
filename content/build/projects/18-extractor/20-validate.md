---
title: Valid is not correct
stage: The parts that do the work
file: checking.py
gives: Wrong amounts stopped before anybody pays them
prod: The first half is a **schema** (Pydantic, Zod, JSON Schema). The second half is called **business rules**, and no provider can check those for you.
deep: structured-output#Valid is not correct | structured-output#Designing a schema that helps
---
`{"total": 100.0}` has the perfect shape. The invoice says *see attachment*. The model invented a number, because the field wanted one. So check twice: is the **shape** right, and is it **supported by the document**?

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
