---
title: Memory that outlives the program
stage: The working program
file: memorydb.py
gives: Facts survive a restart, and the database itself forbids two truths
prod: The index at the end of the schema makes sure the rule holds, whichever program is writing. If something must never happen, let the database refuse it, so you don't depend on every programmer remembering.
deep: memory | architecture
---
Your `Memory` lives in a list. Now the same four actions with a database behind them. One problem is new: two servers may save a fact for the same user in the same second. Then the user lives in Lagos **and** in Accra.

A **partial unique index** forbids it: at most one row per user and key that has no end date.

```build
=== task
`MemoryDB(path)` offers `put`, `current`, `history` and `forget` with the same meaning as `Memory`. An unchanged value only moves `seen`. A new value ends the old row and adds one, in a single transaction. `forget` really deletes, history included.
=== starter
import sqlite3

SCHEMA = """
CREATE TABLE IF NOT EXISTS facts (
  id INTEGER PRIMARY KEY, user TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL,
  day INTEGER NOT NULL, seen INTEGER NOT NULL, until INTEGER, source TEXT NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS one_truth ON facts (user, key) WHERE until = 0;
"""

class MemoryDB:
    def __init__(self, path: str = ":memory:"):
        self.db = sqlite3.connect(path)
        self.db.row_factory = sqlite3.Row
        self.db.executescript("PRAGMA secure_delete = ON;" + SCHEMA)

    def _facts(self, where: str, *values) -> list[dict]:
        return [dict(r) for r in self.db.execute(f"SELECT * FROM facts WHERE {where} ORDER BY id", values)]

    def put(self, user: str, key: str, value: str, day: int, source: str) -> None:
        if True:
            same = self.db.execute("UPDATE facts SET seen = ? WHERE user = ? AND key = ? AND until IS NULL AND value = ?", (day, user, key, value))
            if same.rowcount:
                return
            self.db.execute("UPDATE facts SET until = ? WHERE user = ? AND key = ? AND until IS NULL", (day, user, key))
            self.db.execute("INSERT INTO facts (user, key, value, day, seen, source) VALUES (?, ?, ?, ?, ?, ?)", (user, key, value, day, day, source))

    def current(self, user: str) -> list[dict]:
        return self._facts("user = ? AND until IS NULL", user)

    def history(self, user: str, key: str) -> list[dict]:
        return self._facts("user = ? AND key = ?", user, key)

    def forget(self, user: str, key: str | None = None) -> None:
        with self.db:
            self.db.execute("UPDATE facts SET until = 0 WHERE user = ? AND (? IS NULL OR key = ?)", (user, key, key))
=== lines
if True: :: Two statements without a transaction. A crash between them leaves the user without a city.
WHERE until = 0 :: The rule applies to no row at all. A current fact is one whose end is empty.
UPDATE facts SET until = 0 WHERE user = ? AND (? IS NULL OR key = ?) :: "Forgotten" facts are still in the file. Somebody who asks you to forget has a right to more than that.
=== check
Knows the newest value :: _in(lambda m: (_move(m), _now(m))[1]) == {"city": "Accra"}
Keeps the story :: _in(lambda m: (_move(m), [(f["value"], f["until"]) for f in m.history("a", "city")])[1]) == [("Lagos", 20), ("Accra", None)]
The same again only refreshes :: _in(lambda m: (m.put("a", "city", "Lagos", 1, "chat"), m.put("a", "city", "Lagos", 9, "chat"), [(f["seen"], f["day"]) for f in m.current("a")])[2]) == [(9, 1)]
Two truths are impossible :: _in(_two) == "IntegrityError"
Forgets one thing, or all, for one person :: _in(_forget) == ([], ["Oslo"])
A crash halfway changes nothing :: _in(_crash) == {"city": "Lagos"}
Still there tomorrow :: _in(lambda m: (_move(m), {f["key"]: f["value"] for f in _again(m).current("a")})[1]) == {"city": "Accra"}
=== helpers
import os, tempfile
_all = []
def _in(fn):
    with tempfile.TemporaryDirectory() as d:
        m = MemoryDB(os.path.join(d, "m.db")); m.path = os.path.join(d, "m.db"); _all.append(m)
        try: return fn(m)
        finally:
            for x in _all: x.db.close()
            _all.clear()
def _again(m): n = MemoryDB(m.path); _all.append(n); return n
def _move(m): m.put("a", "city", "Lagos", 1, "chat"); m.put("a", "city", "Accra", 20, "chat")
def _now(m): return {f["key"]: f["value"] for f in m.current("a")}
def _two(m):
    m.put("a", "city", "Lagos", 1, "chat")
    try: m.db.execute("INSERT INTO facts (user, key, value, day, seen, source) VALUES ('a', 'city', 'Accra', 2, 2, 'x')")
    except sqlite3.IntegrityError as e: return type(e).__name__
def _forget(m): _move(m); m.put("b", "city", "Oslo", 1, "chat"); m.forget("a", "city"); return m.history("a", "city"), [f["value"] for f in m.current("b")]
def _crash(m):
    m.put("a", "city", "Lagos", 1, "chat")
    try: m.put("a", "city", None, 2, "chat")
    except Exception: pass
    return _now(m)
=== hint
`with self.db:` starts a transaction with the first change, commits at the end, and rolls back after an error.
=== solution
import sqlite3

SCHEMA = """
CREATE TABLE IF NOT EXISTS facts (
  id INTEGER PRIMARY KEY, user TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL,
  day INTEGER NOT NULL, seen INTEGER NOT NULL, until INTEGER, source TEXT NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS one_truth ON facts (user, key) WHERE until IS NULL;
"""

class MemoryDB:
    def __init__(self, path: str = ":memory:"):
        self.db = sqlite3.connect(path)
        self.db.row_factory = sqlite3.Row
        self.db.executescript("PRAGMA secure_delete = ON;" + SCHEMA)

    def _facts(self, where: str, *values) -> list[dict]:
        return [dict(r) for r in self.db.execute(f"SELECT * FROM facts WHERE {where} ORDER BY id", values)]

    def put(self, user: str, key: str, value: str, day: int, source: str) -> None:
        with self.db:
            same = self.db.execute("UPDATE facts SET seen = ? WHERE user = ? AND key = ? AND until IS NULL AND value = ?", (day, user, key, value))
            if same.rowcount:
                return
            self.db.execute("UPDATE facts SET until = ? WHERE user = ? AND key = ? AND until IS NULL", (day, user, key))
            self.db.execute("INSERT INTO facts (user, key, value, day, seen, source) VALUES (?, ?, ?, ?, ?, ?)", (user, key, value, day, day, source))

    def current(self, user: str) -> list[dict]:
        return self._facts("user = ? AND until IS NULL", user)

    def history(self, user: str, key: str) -> list[dict]:
        return self._facts("user = ? AND key = ?", user, key)

    def forget(self, user: str, key: str | None = None) -> None:
        with self.db:
            self.db.execute("DELETE FROM facts WHERE user = ? AND (? IS NULL OR key = ?)", (user, key, key))
```
