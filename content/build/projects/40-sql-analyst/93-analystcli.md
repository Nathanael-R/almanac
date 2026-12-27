---
title: Hand it to someone who knows no SQL
stage: The working program
file: cli.py
gives: A tool for the whole office that shows how sure it is
prod: Labelling every answer *"Checked by Ada"* or *"Written by the model, not checked"* is one of the highest-leverage UX details in any data assistant: colleagues calibrate their trust immediately when provenance is right next to the numbers.
deep: ai-ux | tool-use
---
Now you hand your SQL analyst to teammates in finance or operations who never want to write a `JOIN`, and should not have to read raw Python tuples like `('Oslo', None)` either. Presenting the answer as a neatly aligned text table with `(empty)` in place of `None`, followed by the exact SQL query that produced it, turns a mysterious AI reply into something anyone can verify or copy into a report.

Just as important is showing where the query came from. Your CLI wires up `ask` to answer questions with a clear provenance stamp (*Checked by Ada* versus *Written by the model, not checked*), `check` to save human-verified SQL for recurring business questions, and `test` to measure how often the model still agrees with that verified library.

```build
=== task
`table(columns, rows)` makes an aligned text table; the empty value shows as `(empty)`. `main(argv)` knows `ask QUESTION`, `check QUESTION SQL NAME` and `test`, which prints how often the model agrees with the checked queries. With no checked queries `test` returns 1. An error from the database also gives 1.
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
