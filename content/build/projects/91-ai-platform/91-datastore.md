---
title: One database, a hundred companies, no mix-ups
stage: The working program
file: datastore.py
gives: Nobody can forget the customer filter, because there is no way to leave it out
prod: Postgres offers row-level security for the same idea. The classic incident is one forgotten `WHERE tenant = ...` in a report that somebody wrote on a Friday.
deep: architecture | security | privacy-and-governance
---
Every row belongs to a customer. If each query has to remember `WHERE tenant = ?`, then one day somebody forgets it.

So hand out a **door** instead of the database: `store.for_tenant("acme")` gives an object that knows only Acme. Whoever holds it cannot even ask about others.

```build
=== task
`Store(path)` has `for_tenant(name)`, which returns a `Door` with `save(who, question, answer, cost, day)`, `answers()`, `spent(month)` and `erase()`. Days are texts like `2026-03-14`; a month is `2026-03`. `answers` returns dicts, newest first. For `erase_tenant`, the store also offers `delete(tenant)` and `count(tenant)`. `expire(tenant, keep_days, today)` deletes what is older and returns how many.
=== starter
import sqlite3

SCHEMA = """CREATE TABLE IF NOT EXISTS answers (
  id INTEGER PRIMARY KEY, tenant TEXT NOT NULL, who TEXT NOT NULL, question TEXT NOT NULL,
  answer TEXT NOT NULL, cost REAL NOT NULL, day TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS by_tenant ON answers (tenant, day);"""

class Door:
    def __init__(self, store: "Store", tenant: str):
        self._store, self.tenant = store, tenant

    def save(self, who: str, question: str, answer: str, cost: float, day: str) -> None:
        with self._store.db as db:
            db.execute("INSERT INTO answers (tenant, who, question, answer, cost, day) VALUES (?, ?, ?, ?, ?, ?)", (self.tenant, who, question, answer, cost, day))

    def answers(self) -> list[dict]:
        rows = self._store.db.execute("SELECT who, question, answer, cost, day FROM answers WHERE tenant = ? ORDER BY id DESC", (self.tenant,))
        return [dict(r) for r in rows]

    def spent(self, month: str) -> float:
        return self._store.db.execute("SELECT COALESCE(SUM(cost), 0) FROM answers WHERE ? <> '' AND substr(day, 1, 7) = ?", (self.tenant, month)).fetchone()[0]

    def erase(self) -> None:
        self._store.delete(self.tenant)

class Store:
    def __init__(self, path: str = ":memory:"):
        self.db = sqlite3.connect(path)
        self.db.row_factory = sqlite3.Row
        self.db.executescript("PRAGMA secure_delete = ON;" + SCHEMA)

    def for_tenant(self, name: str) -> Door:
        return Door(self, name)

    def delete(self, tenant: str) -> None:
        with self.db as db:
            db.execute("DELETE FROM answers WHERE tenant = ?", (tenant,))

    def count(self, tenant: str) -> int:
        return self.db.execute("SELECT COUNT(*) FROM answers WHERE tenant = ?", (tenant,)).fetchone()[0]

    def expire(self, tenant: str, keep_days: int, today: str) -> int:
        with self.db as db:
            return db.execute("DELETE FROM answers WHERE tenant = ? AND day > date(?, ?)", (tenant, today, f"-{keep_days} days")).rowcount
=== lines
WHERE ? <> '' AND substr(day, 1, 7) = ? :: Adds up the costs of all customers. Acme gets a bill for Globex.
WHERE tenant = ? AND day > date(?, ?) :: Deletes the new and keeps the old.
=== check
Sees only its own :: [a["question"] for a in _s().for_tenant("acme").answers()] == ["q2", "q1"]
Adds up only its own :: _s().for_tenant("acme").spent("2026-03") == 3.0
Another month starts at nothing :: _s().for_tenant("acme").spent("2026-04") == 0
Erasing one leaves the other :: _erase() == (0, 1)
Works with erase_tenant :: erase_tenant("acme", {"answers": _s()}) == {"done": True, "left": {}}
Old rows expire :: _old() == (1, ["q2"])
A clever name breaks nothing :: _s().for_tenant("' OR 1=1 --").answers() == []
=== helpers
from erasure import erase_tenant
def _s(): s = Store(); a = s.for_tenant("acme"); a.save("ada", "q1", "x", 1.0, "2026-03-01"); a.save("ada", "q2", "x", 2.0, "2026-03-20"); s.for_tenant("globex").save("gus", "secret", "x", 9.0, "2026-03-02"); return s
def _erase(): s = _s(); s.for_tenant("acme").erase(); return s.count("acme"), s.count("globex")
def _old(): s = _s(); n = s.expire("acme", 7, "2026-03-21"); return n, [a["question"] for a in s.for_tenant("acme").answers()]
=== hint
SQLite can count days: `date('2026-03-21', '-7 days')`.
=== solution
import sqlite3

SCHEMA = """CREATE TABLE IF NOT EXISTS answers (
  id INTEGER PRIMARY KEY, tenant TEXT NOT NULL, who TEXT NOT NULL, question TEXT NOT NULL,
  answer TEXT NOT NULL, cost REAL NOT NULL, day TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS by_tenant ON answers (tenant, day);"""

class Door:
    def __init__(self, store: "Store", tenant: str):
        self._store, self.tenant = store, tenant

    def save(self, who: str, question: str, answer: str, cost: float, day: str) -> None:
        with self._store.db as db:
            db.execute("INSERT INTO answers (tenant, who, question, answer, cost, day) VALUES (?, ?, ?, ?, ?, ?)", (self.tenant, who, question, answer, cost, day))

    def answers(self) -> list[dict]:
        rows = self._store.db.execute("SELECT who, question, answer, cost, day FROM answers WHERE tenant = ? ORDER BY id DESC", (self.tenant,))
        return [dict(r) for r in rows]

    def spent(self, month: str) -> float:
        return self._store.db.execute("SELECT COALESCE(SUM(cost), 0) FROM answers WHERE tenant = ? AND substr(day, 1, 7) = ?", (self.tenant, month)).fetchone()[0]

    def erase(self) -> None:
        self._store.delete(self.tenant)

class Store:
    def __init__(self, path: str = ":memory:"):
        self.db = sqlite3.connect(path)
        self.db.row_factory = sqlite3.Row
        self.db.executescript("PRAGMA secure_delete = ON;" + SCHEMA)

    def for_tenant(self, name: str) -> Door:
        return Door(self, name)

    def delete(self, tenant: str) -> None:
        with self.db as db:
            db.execute("DELETE FROM answers WHERE tenant = ?", (tenant,))

    def count(self, tenant: str) -> int:
        return self.db.execute("SELECT COUNT(*) FROM answers WHERE tenant = ?", (tenant,)).fetchone()[0]

    def expire(self, tenant: str, keep_days: int, today: str) -> int:
        with self.db as db:
            return db.execute("DELETE FROM answers WHERE tenant = ? AND day < date(?, ?)", (tenant, today, f"-{keep_days} days")).rowcount
```
