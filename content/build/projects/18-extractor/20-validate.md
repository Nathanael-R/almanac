---
title: Check the data against the document
stage: The parts that do the work
file: checking.py
gives: Wrong amounts stopped before anybody pays them
prod: A **schema** (Pydantic, Zod or JSON Schema) checks that the data has the right shape. It can't tell you whether the total matches the invoice. That's a **business rule**, and you have to write it yourself.
deep: structured-output#Valid is not correct | structured-output#Designing a schema that helps
---
The JSON is valid, and every field has a value. That says nothing about whether the values are right. Look at the fourth invoice, which does not state a total:

```python
from invoices import INVOICES, model
from parsing import parse

document = INVOICES[3][0]
print(document)
print("-----")
print(parse(model(document)))
```

```output
Bright Clean
Invoice 5530
20 June 2026
Total due: see attachment
-----
{'supplier': 'Bright Clean', 'number': '5530', 'date': '20 June 2026', 'total': 100.0, 'currency': None}
```

The model has written a total of 100.0, a number that appears nowhere. If it is asked for something that is not there, a model tends to invent it, because an answer looks more helpful than none.

## Two kinds of checks

**Shape.** Is the total a number? Is the date written as `YYYY-MM-DD`? Tools such as Pydantic can check this for you.

**Truth.** Does the total appear in the document? Does the supplier's name? Only you can check this, because it depends on your task. A value that can be found in the source is called **grounded**.

Both need a way to say "this is missing". In Python that is `None`, in JSON `null`. If you demand a number in every case, you force the model to invent one.

## The tools

```python
import re

print(f"{92.5:.2f}")
print(isinstance(92.5, (int, float)), isinstance("92.50", (int, float)))
print(bool(re.fullmatch(r"\d{4}-\d{2}-\d{2}", "2026-03-03")))
print(bool(re.fullmatch(r"\d{4}-\d{2}-\d{2}", "3 March 2026")))
```

```output
92.50
True False
True
False
```

- `:.2f` writes a number with two decimals, the way it appears on the invoice. Then you can search for it in the text.
- `isinstance` asks what type a value has. With several types in brackets, any of them is accepted.
- `re.fullmatch` asks whether the **whole** text fits a pattern. `\d{4}` means four digits.

## Report everything at once

Collect all problems in a list instead of stopping at the first. Write each one like a note to a colleague, with the field first and then what is wrong. In the next lesson the model will read exactly these sentences.

```predict
Q: An invoice has no total. Which reply from the model is the right one?
- `"total": 0` >> Zero is a statement: nothing has to be paid. That is wrong.
- `"total": 100.0` >> It has the right shape and is invented. A check that only looks at the shape lets it pass.
+ `"total": null` >> It says honestly that the document has no total. Your check must allow that.
```

```build
=== task
`problems(data, document)` returns a list of problems. It is empty if everything is fine. Each entry begins with the name of the field and a colon.

- **total**: `None` is allowed. Otherwise it must be a number, and written with two decimals it must appear in the document.
- **date**: `None` is allowed. Otherwise it must have the form `YYYY-MM-DD`.
- **supplier**: must be there, and must appear in the document.
=== starter
import re

def problems(data: dict, document: str) -> list[str]:
    found = []
    if not isinstance(data.get("total"), float):
        found.append("total: must be a number")
    return found
=== lines
isinstance(data.get("total"), float) :: This refuses `None` and so forces the model to invent. Allow `None` first, then check the type, then look for the amount in the document.
return found :: Return all problems, not only the first, so that one repair can fix everything.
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

## What you have now

Invented totals and misread names are caught before they do harm. Such rules are often called **business rules**, and they are worth more than any clever prompt, because they always apply.

You know exactly what is wrong. The model can use that.
