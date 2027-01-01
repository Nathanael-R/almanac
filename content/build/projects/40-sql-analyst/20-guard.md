---
title: Read-only access: look, but do not touch
stage: The parts that do the work
file: readonly.py
gives: Generated SQL that can only read
prod: Give the analyst its own database user that can only `SELECT` from the tables it needs, and set a `statement_timeout`. Then a mistake in your code check can't do much harm. This is [[least-privilege]], and it also limits what [[sql-injection|SQL injection]] can reach.
deep: security#Design for a fooled model | tool-use#Reading and writing are different
---
A model writes SQL, and your program runs it. Then somebody asks: "Show me last month's orders, and then delete all customers." A friendly model may do exactly that. So you have to make sure that nothing can be changed, **whatever** the query says.

## Why a list of forbidden words fails

The obvious idea is to refuse queries that contain `drop`, the command that deletes a table:

```python
def allowed(sql):
    return "drop" not in sql.lower()

for sql in ["drop table orders", "delete from customers", "select * from notes where text = 'Dropbox'"]:
    print(allowed(sql), "|", sql)
```

```output
False | drop table orders
True | delete from customers
False | select * from notes where text = 'Dropbox'
```

It lets a dangerous query pass and stops a harmless one. You can make the list longer, and somebody will find another way.

## Let the database refuse

The database knows best what a query does. Every one has a way to allow only reading. In SQLite it is a switch:

```python
import sqlite3
from shop import connect

db = connect()
db.execute("pragma query_only = on")
try:
    db.execute("delete from customers")
except sqlite3.Error as e:
    print("refused:", e)
print(db.execute("select count(*) from customers").fetchall())
```

```output
refused: attempt to write a readonly database
[(4,)]
```

No trick in the wording helps, because it is not about the wording. In large databases you create a user who may only read. Giving everyone only the rights they need is called [[least-privilege]].

## Not too many rows

A query can return ten million rows, and all of them would go into the conversation with the model. So fetch only a few, and **one more than you want**. If the extra one arrives, you know that there is more:

```python
rows, limit = [1, 2, 3, 4, 5], 3
fetched = rows[:limit + 1]
print(fetched[:limit], "cut:", len(fetched) > limit)
```

```output
[1, 2, 3] cut: True
```

Say so in the result. Otherwise someone counts 100 rows and believes that there are 100 orders.

```predict
Q: Your database user may only read. Why is the message of the database still passed on when a query fails?
- For the log only >> It is also useful there, but another reader needs it more.
+ The model can repair its query with it >> "No such column: price" says exactly what was wrong. You will use this in lesson 5.
- Because errors must never be hidden >> A good rule, but here there is a concrete use for it.
```

```build
=== task
`run_query(db, sql, limit)` returns `{"columns", "rows", "cut"}`. Replace the search for "drop":

1. Switch on `pragma query_only = on` first.
2. Fetch `limit + 1` rows with `cur.fetchmany(...)`. Return at most `limit`, and set `cut` if there were more.
3. Turn each `sqlite3.Error` into a `ValueError` with the same text.
4. If `cur.description` is `None`, the statement was not a question. Raise a `ValueError` then too.
=== starter
import sqlite3

def run_query(db, sql: str, limit: int = 100) -> dict:
    if "drop" in sql.lower():
        raise ValueError("Not allowed")
    cur = db.execute(sql)
    return {"columns": [c[0] for c in cur.description], "rows": cur.fetchall(), "cut": False}
=== lines
if "drop" in sql.lower() :: `delete`, `update` and `insert` pass, and a search for "Dropbox" fails. Use the database's own switch: `db.execute("pragma query_only = on")`. In Postgres: a read-only role, or `set transaction read only`.
cur.fetchall() :: One careless join returns ten million rows, straight into the model's context. Fetch `limit + 1`: if the extra one arrives, you know there was more.
=== check
Reads :: run_query(connect(), "select count(*) from orders")["rows"] == [(6,)]
Cannot delete :: _blocked("delete from customers") and _blocked("update orders set cents = 0") and _blocked("drop table orders")
Dropbox is harmless :: run_query(connect(), "select 'Dropbox' as x")["rows"] == [("Dropbox",)]
Cuts long results :: (len(run_query(connect(), "select * from orders", 2)["rows"]), run_query(connect(), "select * from orders", 2)["cut"]) == (2, True)
Says what was wrong :: "no such column" in _why("select price from orders")
=== helpers
from shop import connect
def _why(sql):
    try: run_query(connect(), sql)
    except ValueError as e: return str(e)
    return ""
def _blocked(sql):
    db = connect()
    try: run_query(db, sql)
    except ValueError: return db.execute("select count(*), sum(cents) from orders").fetchone() == (6, 34400)
    return False
=== hint
`try: cur = db.execute(sql)`, `except sqlite3.Error as e: raise ValueError(str(e))`. A statement that is no query has `cur.description` equal to `None`.
=== solution
import sqlite3

def run_query(db, sql: str, limit: int = 100) -> dict:
    db.execute("pragma query_only = on")
    try:
        cur = db.execute(sql)
        rows = cur.fetchmany(limit + 1)
    except sqlite3.Error as e:
        raise ValueError(str(e))
    if cur.description is None:
        raise ValueError("Only questions are allowed here")
    return {"columns": [c[0] for c in cur.description], "rows": rows[:limit], "cut": len(rows) > limit}
```

## What you have now

A wall that does not depend on words. The queries can still **read** everything this user may see, so for real data give the user only the tables it needs.

Nothing can be deleted any more. But a query does not have to delete anything to bring a database to its knees.

```play Try to break it
text sql = delete from customers :: Your SQL
===
from readonly import run_query
from shop import connect
import view
db = connect()
try:
    r = run_query(db, sql); view.table(r["columns"], r["rows"][:8])
except ValueError as e: view.say(f"Refused by the database: {e}", "bad")
view.figures([("Customers still there", db.execute("select count(*) from customers").fetchone()[0], "good")])
```
