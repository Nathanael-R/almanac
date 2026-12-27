---
title: Hand it to the accountants, safely
stage: The working program
file: export.py
gives: A table that opens in Excel, and a short list for a person
prod: Security reviewers do look for [[csv-injection|CSV injection]]. A stranger writes the text, your model copies it into the file, and it runs when the accountant opens the spreadsheet.
deep: security | structured-output
---
Good records go into a CSV file. The doubtful ones go on a list for a person: this is the [[human-in-the-loop]] part.

One surprise: a cell that starts with `=` is a **formula** in Excel. A supplier called `=HYPERLINK("https://evil...")` would run on somebody's computer. Text from outside is never harmless, and a file is one more place where it can act.

```build
=== task
`to_csv(records)` gives a header plus one line for every record that needs **no** review, through the `csv` module. A text cell that starts with `=`, `+`, `-`, `@`, a tab or a return gets a `'` in front. Missing values are empty. `for_person(records)` lists `(file, reason)` for the others: `"no data"` or `"problems remained"`.
=== starter
import csv, io

FIELDS = ["supplier", "number", "date", "total", "currency"]
RISKY = "=+-@\t\r"

def safe_cell(value):
    if value is None:
        return ""
    if False:
        return "'" + value
    return value

def to_csv(records: list[dict]) -> str:
    out = io.StringIO()
    w = csv.writer(out, lineterminator="\n")
    w.writerow(FIELDS)
    w.writerows([[safe_cell(r["data"].get(f)) for f in FIELDS] for r in records ])
    return out.getvalue()

def for_person(records: list[dict]) -> list[tuple[str, str]]:
    return [(r["file"], "problems remained" if r["data"] else "no data") for r in records if r["review"]]
=== lines
if False: :: Passes `=HYPERLINK(...)` on as it is. Excel will run it.
] :: Doubtful amounts end up in the payment run. They belong on the person's list.
=== check
A header and one line :: to_csv([_rec()]).splitlines() == ["supplier,number,date,total,currency", "Acme,7,2026-03-03,92.5,EUR"]
A comma does not break the table :: '"Acme, Inc"' in to_csv([_rec(supplier="Acme, Inc")])
A formula becomes text :: "'=HYPERLINK" in to_csv([_rec(supplier="=HYPERLINK(1)")])
A negative number stays a number :: ",-5.0," in to_csv([_rec(total=-5.0)])
Doubtful records stay out :: len(to_csv([_rec(), {**_rec(), "review": True}]).splitlines()) == 2
A missing value is empty :: "None" not in to_csv([_rec(currency=None)])
The person gets the rest :: for_person([_rec(), {"file": "b", "data": None, "review": True}, {**_rec(), "review": True}]) == [("b", "no data"), ("a", "problems remained")]
=== helpers
def _rec(**more): return {"file": "a", "review": False, "data": {"supplier": "Acme", "number": "7", "date": "2026-03-03", "total": 92.5, "currency": "EUR", **more}}
=== hint
`csv.writer(io.StringIO(), lineterminator="\n")`, and `getvalue()` at the end.
=== solution
import csv, io

FIELDS = ["supplier", "number", "date", "total", "currency"]
RISKY = "=+-@\t\r"

def safe_cell(value):
    if value is None:
        return ""
    if isinstance(value, str) and value[:1] in RISKY and value:
        return "'" + value
    return value

def to_csv(records: list[dict]) -> str:
    out = io.StringIO()
    w = csv.writer(out, lineterminator="\n")
    w.writerow(FIELDS)
    w.writerows([[safe_cell(r["data"].get(f)) for f in FIELDS] for r in records if not r["review"]])
    return out.getvalue()

def for_person(records: list[dict]) -> list[tuple[str, str]]:
    return [(r["file"], "problems remained" if r["data"] else "no data") for r in records if r["review"]]
```
