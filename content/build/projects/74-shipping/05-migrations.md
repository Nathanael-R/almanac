---
title: Change the database while it is in use
stage: Fit for a server
file: migrations.py
gives: Database changes that run once, in order, and never half
prod: Application code rolls back in seconds, whereas destructive database migrations (dropping columns, changing vector dimensions) can corrupt or lock live tables for hours. Production teams use Alembic or Flyway with expand-and-contract migrations so old and new code versions can run side by side safely during deploys.
deep: deployment#Database changes
---
Version 2 needs a new column. You cannot stop the shop, and during the release old and new code run **side by side**. So a [[migration]] has rules:

1. The changes are numbered, and the database remembers the last number.
2. Each change happens completely or not at all, in a [[transaction]].
3. The old code must survive it. **Adding** is safe. Renaming or deleting breaks the old version that is still running, and makes going back impossible. First add, later, in another release, remove.

```build
=== task
`migrate(db, steps)` runs the steps that are missing and returns how many ran. The number of the last one is in `PRAGMA user_version`. If a step fails, that step is undone completely, and the error goes on. `breaks_old_code(sql)` is True for changes that delete or rename.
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
