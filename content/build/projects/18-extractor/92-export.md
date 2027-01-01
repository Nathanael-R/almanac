---
title: Export a table that is safe to open
stage: The working program
file: export.py
gives: A table that opens in Excel, and a short list for a person
prod: Security reviewers do look for [[csv-injection|CSV injection]]. A stranger writes the text, your model copies it into the file, and it runs when the accountant opens the spreadsheet.
deep: security | structured-output
---
Accountants work with spreadsheets. So the good records go into a **CSV file**, a table as plain text, and the doubtful ones onto a list for a person. Involving a person where the machine is unsure is called [[human-in-the-loop]].

## Let the csv module write the table

Joining values with commas by hand breaks as soon as a value contains a comma. The `csv` module puts such values in quotes. `io.StringIO` is a file that exists only in memory:

```python
import csv, io

out = io.StringIO()
writer = csv.writer(out, lineterminator="\n")
writer.writerow(["supplier", "total"])
writer.writerow(["Acme, Inc", 92.5])
print(out.getvalue())
```

```output
supplier,total
"Acme, Inc",92.5
```

## A cell can be dangerous

If a cell begins with `=`, Excel takes it for a **formula** and runs it. The supplier's name comes from a document that a stranger wrote. If the name is `=HYPERLINK("https://evil...")`, it becomes active on the accountant's computer. This attack is called [[csv-injection|CSV injection]]. `+`, `-`, `@`, a tab and a return at the beginning are dangerous as well.

The defence is an apostrophe in front, because then Excel treats the cell as text:

```python
RISKY = "=+-@\t\r"
for value in ["Acme", "=1+1", -5.0]:
    is_text = isinstance(value, str)
    print(repr("'" + value if is_text and value[:1] in RISKY else value))
```

```output
'Acme'
"'=1+1"
-5.0
```

Only text needs this. The number -5.0 is a real number and must stay one, or nobody can add it up.

Take care with an empty text: `"" in RISKY` is `True` in Python, because every string contains the empty one. So also check that the value is not empty.

```predict
Q: Why can text that **your own program** writes be dangerous?
- It cannot, you wrote the program >> The program only passes the text on.
+ The text comes from a document that somebody else wrote >> It went from the stranger to the model, to your file, and to the accountant. What counts is where it began.
- Because models are dangerous >> The model only copied it. The same happens with a web form.
```

```build
=== task
- In `safe_cell`, a text that is not empty and begins with a character from `RISKY` gets a `'` in front. Numbers stay as they are.
- In `to_csv`, include only records that need **no** review.

`for_person` is finished. Compare it with `to_csv`: every record must appear in exactly one of them.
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

## What you have now

A table that opens correctly and does no harm, and a list of what needs human eyes. Keep the principle in mind for the later projects: text from outside is never harmless, however many steps it has gone through.

One command is missing that does it all.
