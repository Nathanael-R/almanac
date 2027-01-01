---
title: One database without mix-ups
stage: The working program
file: datastore.py
gives: Nobody can forget the customer filter, because there is no way to leave it out
prod: Postgres has row-level security for this. The usual accident is a report somebody wrote on a Friday, with `WHERE tenant = ...` missing.
deep: architecture | security | privacy-and-governance
---
All the customers' data is in one table. In each row it says who it belongs to. So each query needs `WHERE tenant = ?`. And one Friday afternoon, somebody writes a small report and forgets it.

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE answers (tenant, cost)")
db.executemany("INSERT INTO answers VALUES (?, ?)", [("acme", 3), ("globex", 900), ("acme", 2)])
print("with the filter:   ", db.execute("SELECT SUM(cost) FROM answers WHERE tenant = ?", ("acme",)).fetchone()[0])
print("without the filter:", db.execute("SELECT SUM(cost) FROM answers").fetchone()[0])
```

```output
with the filter:    5
without the filter: 905
```

There is no error, only a number. Acme gets the bill for Globex.

## Make the mistake impossible

You could tell everybody to take better care. That helps until next Friday. It is better if one **cannot** forget it. Nobody gets the database itself. They get a door that leads into only one room:

```python
from datastore import Store

store = Store()
store.for_tenant("globex").save("gus", "secret plan?", "yes", 900, "2026-03-14")
door = store.for_tenant("acme")
door.save("ada", "opening hours?", "9 to 5", 3, "2026-03-14")
print(door.answers())
print(door.spent("2026-03"))
```

```output
[{'who': 'ada', 'question': 'opening hours?', 'answer': '9 to 5', 'cost': 3.0, 'day': '2026-03-14'}]
3.0
```

Whoever holds `door` cannot even ask for Globex. There is no parameter for it. The filter is written once, inside the class, and you check it there very carefully.

```predict
Q: A colleague says: "I check in every code review whether the filter is there. That is enough." What do you answer?
- That is enough, if they are careful >> For how many years, and who does it during their holidays?
+ A design in which the mistake cannot happen is better than any amount of care >> People get tired. This idea is worth more than any single trick in this project.
- Then we do not need the review any more >> Oh yes, you do, for everything else.
```

## Do not keep it for ever

Each customer has a number of days, `keep_days`. What is older has to go. SQLite can calculate with dates:

```python
import sqlite3

print(sqlite3.connect(":memory:").execute("SELECT date('2026-03-21', '-7 days')").fetchone()[0])
```

```output
2026-03-14
```

If you write dates as year-month-day, you can compare them like texts. The older ones are smaller.

```build
=== task
Two mistakes are in the queries, and neither raises an error:

1. `spent` adds up the costs of all customers.
2. `expire` deletes the new rows and keeps the old.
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

## What you have now

A database in which mixing up customers is not a question of care any more. PostgreSQL can do the same with its row-level security. Then even a query without a filter returns only the rows of one customer.

The rules, the store, the diary: everything is there. Now a request comes in.
