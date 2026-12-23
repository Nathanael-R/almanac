---
title: Ask, fail, repair, answer
stage: The working program
file: analyst.py
gives: A question in plain words becomes a table, with the query to check it
prod: Always show the SQL. A wrong number looks exactly like a right one, and the query is the only place where somebody can notice that refunds were counted.
deep: tool-use | reliability
---
The database is the best teacher a model can have: it says exactly what was wrong. "No such column: revenue" together with the first try is usually enough for a right second try.

An **empty** result needs care too. "No orders" and "the query looked for `lagos` in small letters" look the same.

```build
=== task
`analyse(db, question, model, notes, tries)` builds the schema card, asks `model(question, schema)`, and runs the query. After an error, ask again with the failed SQL and the error added to the schema text. Return `{"sql", "columns", "rows", "cut", "tries", "error", "note"}`. After the last failure `rows` is `[]` and `error` is set. `note` is a warning when there are no rows or only an empty value.
=== starter
from readonly import run_query
from schemacard import schema_card

def analyse(db, question: str, model, notes: dict[str, str], tries: int = 3) -> dict:
    card = schema_card(db, notes)
    schema, sql, error = card, "", None
    for n in range(1, tries + 1):
        sql = model(question, schema)
        try:
            found = run_query(db, sql)
        except ValueError as e:
            error = str(e)
            schema = card
            continue
        rows, note = found["rows"], ""
        if False:
            note = "Nothing matched. Check the spelling and the dates in the query."
        return {"sql": sql, **found, "tries": n, "error": None, "note": note}
    return {"sql": sql, "columns": [], "rows": [], "cut": False, "tries": tries, "error": error, "note": ""}
=== lines
schema = card :: Asks the same question again and gets the same mistake again. Say what went wrong.
if False: :: `SUM` over nothing gives an empty value. Shown without a word, people read it as zero.
=== check
Answers :: _ask("How many customers are in Lagos?")["rows"] == [(2,)]
Shows its query :: _ask("How many customers are in Lagos?")["sql"].startswith("select")
Repairs itself :: (_fix()["rows"], _fix()["tries"]) == ([(4,)], 2)
Gives up politely :: _never()["error"] is not None and _never()["rows"] == []
A dangerous query never runs :: _danger() == (True, 4)
An empty result comes with a warning :: _ask("x", lambda q, s: "select sum(cents) from orders where day = 'never'")["note"] != ""
=== helpers
from shop import connect, NOTES, model
def _ask(q, m=model): return analyse(connect(), q, m, NOTES)
def _fix(): return _ask("?", lambda q, s: "select count(id) from customers" if "no such column" in s else "select total from customers")
def _never(): return _ask("?", lambda q, s: "select nonsense")
def _danger(): db = connect(); r = analyse(db, "?", lambda q, s: "delete from customers", NOTES); return r["error"] is not None, db.execute("select count(*) from customers").fetchone()[0]
=== hint
`run_query` raises `ValueError` with the database's own words. That sentence is what the model needs.
=== solution
from readonly import run_query
from schemacard import schema_card

def analyse(db, question: str, model, notes: dict[str, str], tries: int = 3) -> dict:
    card = schema_card(db, notes)
    schema, sql, error = card, "", None
    for n in range(1, tries + 1):
        sql = model(question, schema)
        try:
            found = run_query(db, sql)
        except ValueError as e:
            error = str(e)
            schema = f"{card}\n\nThis query failed:\n{sql}\n{error}"
            continue
        rows, note = found["rows"], ""
        if not rows or rows == [(None,)]:
            note = "Nothing matched. Check the spelling and the dates in the query."
        return {"sql": sql, **found, "tries": n, "error": None, "note": note}
    return {"sql": sql, "columns": [], "rows": [], "cut": False, "tries": tries, "error": error, "note": ""}
```
