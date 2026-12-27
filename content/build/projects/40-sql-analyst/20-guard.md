---
title: Look, but do not touch
stage: The parts that do the work
file: readonly.py
gives: Generated SQL that can only read, and never runs for ever
prod: In production, back your analyst with a database user granted `SELECT` permissions only on the exact tables it needs, paired with a strict `statement_timeout`. Code checks are a second lock, never the first. That is [[least-privilege]], and it sharply limits the blast radius of [[sql-injection|SQL injection]].
deep: security#Design for a fooled model | tool-use#Reading and writing are different
---
The moment you let a language model write SQL against a live database, someone will type *"Show last month's orders, then delete the customers table."* Trying to defend against that by scanning the SQL string for the word `DROP` is a losing game: attackers slip past with comments, `DELETE`, or `UPDATE`, while a harmless query looking up a customer named *Dropbox* gets wrongly blocked.

Instead of playing word-filter whack-a-mole, let the **database engine itself** enforce read-only mode so no write can ever execute, no matter how cleverly the SQL is disguised. At the same time, cap how many rows you fetch (one accidental cross-join can dump millions of rows straight into the model's context) and report whether results were cut short.

```build
=== task
Run the query so that nothing can be written, return `{"columns", "rows", "cut"}` with at most `limit` rows, and set `cut` to `True` if there were more. Turn every database error into `ValueError` with the database's message.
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
