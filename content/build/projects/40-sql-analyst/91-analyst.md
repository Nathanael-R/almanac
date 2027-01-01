---
title: Repair a failed query with the error message
stage: The working program
file: analyst.py
gives: A question in plain words becomes a table, with the query to check it
prod: Show people the SQL. A wrong number looks just as convincing as a right one, and somebody reading the query might spot that it counted refunds.
deep: tool-use | reliability
---
The model writes `select sum(revenue) from orders`. The database replies: "no such column: revenue". A person would read that, look at the list of columns, and correct the query. The model can do that too, if you show it the message.

## Ask again, but not the same thing

You know the **repair loop** from the invoice reader. If you simply ask the same question again, you will probably get the same mistake again. The second request must contain the failed query and the error:

```python
card = "orders.cents INTEGER"
sql, error = "select sum(revenue) from orders", "no such column: revenue"
print(f"{card}\n\nThis query failed:\n{sql}\n{error}")
```

```output
orders.cents INTEGER

This query failed:
select sum(revenue) from orders
no such column: revenue
```

Two or three attempts are enough. If the model has not found it by then, the question or the description is the problem.

## Nothing found is a result too

It becomes more difficult if a query works but finds nothing:

```python
from readonly import run_query
from shop import connect

db = connect()
print(run_query(db, "select id from orders where day = 'never'")["rows"])
print(run_query(db, "select sum(cents) from orders where day = 'never'")["rows"])
```

```output
[]
[(None,)]
```

The second one surprises many people. `sum` over nothing gives **one row with an empty value**, in Python `(None,)`. People tend to read this as zero. But perhaps the model has only misspelled a city. So add a note: nothing matched, please check the query.

## Always show the query

A wrong number looks exactly as convincing as a right one. If the query stands next to it, somebody can see that refunds were included. So the result contains it, always.

```predict
Q: The answer to "revenue in Lagos" is empty. What is the most helpful thing to say?
- "Revenue in Lagos: 0" >> Perhaps the query looked for `lagos` in small letters. Then 0 would be wrong.
+ "Nothing matched", with the query and advice to check the spelling >> It says honestly what is known, and how to find out more.
- An error message >> Nothing went wrong technically. An empty result can also be the right one.
```

```build
=== task
Two lines in `analyse` are wrong:

1. After an error, extend the schema text by the failed query and the message, as in the example above.
2. Set the note if there are no rows, or if the only row contains only an empty value.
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

## What you have now

An analyst that learns from its mistakes, and says so when it finds nothing. Three attempts, and then it gives up politely.

One kind of mistake cannot be found this way: a query that runs, finds something, and means something else than you do.
