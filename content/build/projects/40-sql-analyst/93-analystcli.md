---
title: A tool that shows how sure it is
stage: The working program
file: cli.py
gives: A tool for the whole office that shows how sure it is
prod: Tell people whether an answer was *"Checked by Ada"* or *"Written by the model, not checked"*. Put it right beside the number, so they know how much to rely on it.
deep: ai-ux | tool-use
---
Your users work in accounting or sales. They see `[('Oslo', None)]` and close the window. So the last lesson is about presentation, and that is more than decoration here. It decides whether somebody can judge the answer.

## A readable table

Each column gets as wide as its longest cell. `ljust` fills up a text with spaces on the right:

```python
rows = [["city", "orders"], ["Lagos", "3"], ["Oslo", "2"]]
widths = [max(len(r[i]) for r in rows) for i in range(2)]
print(widths)
for r in rows:
    print("  ".join(cell.ljust(w) for cell, w in zip(r, widths)).rstrip())
```

```output
[5, 6]
city   orders
Lagos  3
Oslo   2
```

An empty value appears as `(empty)`. People in an office do not know what `None` means.

## Where does the answer come from?

Under each table stands the query, and below it one of these two sentences:

- *Checked by Ada.*
- *Written by the model, not checked.*

This little line may be the most important one in the program. It tells people how much they can rely on the number, exactly where they see it.

## Test, but not nothing

`test` calculates how often the model agrees with the checked queries. If there are none yet, the calculation would be 0 of 0. As in the evaluation lab, a test without questions must not look like a success:

```python
known = {}
try:
    if not known:
        raise ValueError("There are no checked queries yet")
    print("100%")
except ValueError as e:
    print("Error:", e)
```

```output
Error: There are no checked queries yet
```

```predict
Q: A director copies a number from your tool into a presentation. Under it stood "Written by the model, not checked". What have you achieved?
- Nothing, the director ignored it >> Perhaps. But now it can be shown that the number was not checked.
+ The director had the information needed to decide >> A tool cannot prevent every mistake. It must not hide how sure it is.
- The number is guaranteed to be right >> No note can do that.
```

```build
=== task
Two lines are wrong:

1. In `table`, show empty values as `(empty)`.
2. In `test`, raise the `ValueError` if there are no checked queries.
=== starter
from schemacard import schema_card
from shop import NOTES, connect, model
from sqleval import accuracy
from verified import Verified

USAGE = """python run.py ask QUESTION               ask the shop's database
python run.py check QUESTION SQL NAME    save a query you have checked
python run.py test                       does the model agree with the checked ones?"""

def table(columns: list[str], rows: list[tuple]) -> str:
    cells = [list(columns)] + [[str(v) for v in r] for r in rows]
    widths = [max(len(r[i]) for r in cells) for i in range(len(columns))]
    return "\n".join("  ".join(c.ljust(w) for c, w in zip(r, widths)).rstrip() for r in cells)

def main(argv: list[str]) -> int:
    db, verified = connect(), Verified("checked.json")
    try:
        match argv:
            case ["ask", question]:
                r = verified.answer(db, question, model, NOTES)
                if r["error"]:
                    raise ValueError(f"I could not write a working query. {r['error']}")
                print(table(r["columns"], r["rows"]))
                print(f"\n{r['sql']}\n" + (f"Checked by {r['checked_by']}." if r["checked_by"] else "Written by the model, not checked."))
                if r["note"]:
                    print(r["note"])
            case ["check", question, sql, name]:
                verified.add(db, question, sql, name)
                print("Saved.")
            case ["test"]:
                if False:
                    raise ValueError("There are no checked queries yet")
                print(f"The model agrees with {accuracy(db, verified.pairs(model, schema_card(db, NOTES))):.0%} of {len(verified.known)} checked queries.")
            case _:
                print(USAGE)
                return 2
    except (OSError, ValueError) as e:
        print(f"Error: {e}")
        return 1
    return 0
=== lines
str(v) :: Office people do not know what `None` is.
if False: :: Nothing to test, so 0 of 0. Dividing by zero is the kind outcome, printing "100%" the bad one.
=== check
Aligned :: table(["city", "n"], [("Lagos", 2), ("Oslo", None)]).split("\n") == ["city   n", "Lagos  2", "Oslo   (empty)"]
Says it is not checked :: "not checked" in _run(["ask", "How many customers are in Lagos?"])[0][1]
Checked by a person :: "Checked by ada" in _run(["check", *GOLD[1], "ada"], ["ask", GOLD[1][0]])[1][1]
Tests the model :: "100%" in _run(["check", *GOLD[1], "ada"], ["test"])[1][1]
Codes :: [c for c, _ in _run([], ["test"], ["check", "q", "select nope", "ada"])] == [2, 1, 1]
=== helpers
import contextlib, io, os, tempfile
from shop import GOLD
def _run(*calls):
    here, out = os.getcwd(), []
    with tempfile.TemporaryDirectory() as d:
        os.chdir(d)
        try:
            for a in calls:
                b = io.StringIO()
                with contextlib.redirect_stdout(b): c = main(list(a))
                out.append((c, b.getvalue()))
        finally: os.chdir(here)
    return out
=== hint
Width of a column: the longest cell, header included. `"  ".join(cell.ljust(w))`, then `.rstrip()`.
=== solution
from schemacard import schema_card
from shop import NOTES, connect, model
from sqleval import accuracy
from verified import Verified

USAGE = """python run.py ask QUESTION               ask the shop's database
python run.py check QUESTION SQL NAME    save a query you have checked
python run.py test                       does the model agree with the checked ones?"""

def table(columns: list[str], rows: list[tuple]) -> str:
    cells = [list(columns)] + [["(empty)" if v is None else str(v) for v in r] for r in rows]
    widths = [max(len(r[i]) for r in cells) for i in range(len(columns))]
    return "\n".join("  ".join(c.ljust(w) for c, w in zip(r, widths)).rstrip() for r in cells)

def main(argv: list[str]) -> int:
    db, verified = connect(), Verified("checked.json")
    try:
        match argv:
            case ["ask", question]:
                r = verified.answer(db, question, model, NOTES)
                if r["error"]:
                    raise ValueError(f"I could not write a working query. {r['error']}")
                print(table(r["columns"], r["rows"]))
                print(f"\n{r['sql']}\n" + (f"Checked by {r['checked_by']}." if r["checked_by"] else "Written by the model, not checked."))
                if r["note"]:
                    print(r["note"])
            case ["check", question, sql, name]:
                verified.add(db, question, sql, name)
                print("Saved.")
            case ["test"]:
                if not verified.known:
                    raise ValueError("There are no checked queries yet")
                print(f"The model agrees with {accuracy(db, verified.pairs(model, schema_card(db, NOTES))):.0%} of {len(verified.known)} checked queries.")
            case _:
                print(USAGE)
                return 2
    except (OSError, ValueError) as e:
        print(f"Error: {e}")
        return 1
    return 0
```

## What you have built

An assistant that anyone in the company can ask, that cannot damage anything, repairs its own mistakes, and says honestly where each number comes from. The pattern behind it will come back: the model proposes, ordinary code checks, and a person's knowledge has the last word.

Up to this point everything has been text and numbers. The next project, **Search pictures with words**, shows how a model can work with images.
