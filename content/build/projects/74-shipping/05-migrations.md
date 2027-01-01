---
title: Migrations: change the database while it is in use
stage: Fit for a server
file: migrations.py
gives: Database changes that run once, in order, and never half
prod: You can roll code back in seconds. If you've dropped a column or changed the size of your vectors, you can't. Teams use Alembic or Flyway, and add the new column before they remove the old one, so that both versions of the code work during the deploy.
deep: deployment#Database changes
---
Version 2 of your service wants to store how many tokens each answer used. So the table needs a new column. You could open the database and type in the command. And on the test server? And on your colleague's computer? And in which order?

A [[migration]] is such a change written down, as part of your program. There are three rules.

## 1. Numbered, and each one runs only once

The database itself remembers the number of the last change. In SQLite there is a place for it, `user_version`. At every start the program looks at it, and runs only what is missing:

```python
steps = ["create the table", "add a column", "add an index"]
for done in [0, 2, 3]:
    print("done:", done, "-> still to do:", steps[done:])
```

```output
done: 0 -> still to do: ['create the table', 'add a column', 'add an index']
done: 2 -> still to do: ['add an index']
done: 3 -> still to do: []
```

## 2. Completely or not at all

A change can consist of several commands. If the second fails, the first must be undone as well. Otherwise you have half a change, and the next attempt fails because the table "already exists". This is what a [[transaction]] does, with `BEGIN`, `COMMIT` and `ROLLBACK`:

```python
import sqlite3

db = sqlite3.connect(":memory:", isolation_level=None)
db.execute("BEGIN")
db.execute("CREATE TABLE a (x)")
try:
    db.execute("CREATE TABEL b (x)")
except sqlite3.OperationalError as e:
    print("failed:", e)
    db.execute("ROLLBACK")
print("tables:", db.execute("SELECT name FROM sqlite_master").fetchall())
```

```output
failed: near "TABEL": syntax error
tables: []
```

Table `a` has disappeared again, although its command was correct.

## 3. The old program must survive it

During a release, the old and the new version run **at the same time**, on the same database.

```predict
Q: The column `name` is to be called `full_name` from now on. You rename it, and release the new version. What happens during these minutes?
- Nothing, both versions know what is meant >> The old one asks for `name`. Does that still exist?
+ The old version, which still serves most people, fails at every request >> And you cannot go back to it either. So first **add** the new column, let the program fill both, and remove the old one weeks later.
- The database refuses to do it >> It does exactly what you tell it.
```

So adding is safe. Deleting and renaming are not.

```build
=== task
1. `migrate` runs every step each time. Begin after the last one that is done, and give the steps the right numbers.
2. If a command fails, the step is completed with `COMMIT` all the same. It has to be undone.
=== starter
import re

def migrate(db, steps: list[list[str]]) -> int:
    done = db.execute("PRAGMA user_version").fetchone()[0]
    for number, commands in enumerate(steps, start=1):
        db.execute("BEGIN")
        try:
            for command in commands:
                db.execute(command)
            db.execute(f"PRAGMA user_version = {number}")
        except Exception:
            db.execute("COMMIT")
            raise
        db.execute("COMMIT")
    return max(0, len(steps) - done)

def breaks_old_code(sql: str) -> bool:
    return bool(re.search(r"\b(DROP|RENAME)\b", sql, re.I))
=== lines
db.execute("COMMIT") :: A step of two commands fails at the second. This keeps the first, and the next attempt fails with "table already exists".
for number, commands in enumerate(steps, start=1): :: This runs everything again at each start. Begin after the last one.
=== check
Runs all on a new database :: _m()[0] == 2
Runs each only once :: _again() == 0 :: `steps[done:]`
Only the missing ones :: _more() == 1
A failed step leaves nothing behind :: _half() == ([], 0) :: `ROLLBACK`
Adding is safe :: not breaks_old_code("ALTER TABLE t ADD COLUMN x TEXT")
Deleting and renaming are not :: breaks_old_code("ALTER TABLE t DROP COLUMN x") and breaks_old_code("alter table t rename to u") and breaks_old_code("DROP TABLE t")
=== helpers
import sqlite3
S = [["CREATE TABLE answers (id INTEGER PRIMARY KEY, question TEXT)"], ["ALTER TABLE answers ADD COLUMN tokens INTEGER"]]
def _m(steps=S): db = sqlite3.connect(":memory:"); return migrate(db, steps), db
def _again(): _, db = _m(); return migrate(db, S)
def _more(): _, db = _m(); return migrate(db, S + [["CREATE TABLE b (x)"]])
def _half():
    db = sqlite3.connect(":memory:")
    try: migrate(db, [["CREATE TABLE a (x)", "CREATE BROKEN"]])
    except sqlite3.Error: pass
    return db.execute("SELECT name FROM sqlite_master").fetchall(), db.execute("PRAGMA user_version").fetchone()[0]
=== hint
`steps[done:]` with `start=done + 1`, and `ROLLBACK` when a step fails.
=== solution
import re

def migrate(db, steps: list[list[str]]) -> int:
    done = db.execute("PRAGMA user_version").fetchone()[0]
    for number, commands in enumerate(steps[done:], start=done + 1):
        db.execute("BEGIN")
        try:
            for command in commands:
                db.execute(command)
            db.execute(f"PRAGMA user_version = {number}")
        except Exception:
            db.execute("ROLLBACK")
            raise
        db.execute("COMMIT")
    return max(0, len(steps) - done)

def breaks_old_code(sql: str) -> bool:
    return bool(re.search(r"\b(DROP|RENAME)\b", sql, re.I))
```

## What you have now

A database that grows along with the program, in every place and in the same order. If you take only one rule with you: first add, and remove much later.

Technically, you can release now. Should you?
