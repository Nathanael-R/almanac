---
title: Remember every case
stage: A desk that is open
file: casebook.py
gives: Conversations that survive a restart and wait for a colleague
prod: Don't keep conversations in a server's memory. You'll have several servers, and any of them can restart at any time. A service that works this way is called stateless.
deep: python-and-services
---
Between two messages of a customer may lie ten seconds or two days. The next message may reach another server. So everything about a case goes into the database after each turn, and is read again before the next.

A case has a **state**: `open` (the agent answers), `person` (a colleague has it) or `closed`.

```build
=== task
Complete `Casebook`: `case_for(customer)` returns the id of their case that is not closed, or starts one. `save` and `load` keep the messages. `give(case, note)` sets the state to `person` and stores the summary. `waiting()` lists `(id, customer, note)` for people, oldest first. `close(case)`.
=== starter
import json

class Casebook:
    def __init__(self, db):
        self.db = db
        db.execute("CREATE TABLE IF NOT EXISTS cases (id INTEGER PRIMARY KEY, customer TEXT, state TEXT, messages TEXT, note TEXT)")

    def case_for(self, customer: str) -> int:
        row = self.db.execute("SELECT id FROM cases WHERE customer = ? ORDER BY id", (customer,)).fetchone()
        if row:
            return row[0]
        with self.db:
            return self.db.execute("INSERT INTO cases (customer, state, messages) VALUES (?, 'open', '[]')", (customer,)).lastrowid

    def load(self, case: int) -> list[dict]:
        return json.loads(self.db.execute("SELECT messages FROM cases WHERE id = ?", (case,)).fetchone()[0])

    def save(self, case: int, messages: list[dict]) -> None:
        with self.db:
            self.db.execute("UPDATE cases SET messages = ? WHERE id = ?", (json.dumps(messages), case))

    def state(self, case: int) -> str:
        return self.db.execute("SELECT state FROM cases WHERE id = ?", (case,)).fetchone()[0]

    def give(self, case: int, note: dict) -> None:
        with self.db:
            self.db.execute("UPDATE cases SET note = ? WHERE id = ?", (json.dumps(note), case))

    def waiting(self) -> list[tuple]:
        rows = self.db.execute("SELECT id, customer, note FROM cases WHERE state = 'person' ORDER BY id")
        return [(i, customer, json.loads(note)) for i, customer, note in rows]

    def close(self, case: int) -> None:
        with self.db:
            self.db.execute("UPDATE cases SET state = 'closed' WHERE id = ?", (case,))
=== lines
WHERE customer = ? :: This finds old, finished cases too. The customer writes about something new and lands in a conversation from March.
"UPDATE cases SET note = ? WHERE id = ?", (json.dumps(note), case) :: The state stays `open`, so the agent keeps talking over the colleague.
=== check
One case per customer :: _c().case_for("ada") == 1 and _again() == (1, 1)
A new one after closing :: _closed() == (1, 2) :: `AND state != 'closed'`
Keeps the messages :: _kept() == [{"role": "user", "content": "hi"}]
Starts empty :: _c().load(1) == []
A colleague sees it :: _given() == ("person", [(1, "ada", {"why": "legal"})]) :: set `state = 'person'`
=== helpers
from shopdata import open_shop
def _c(): c = Casebook(open_shop()); c.case_for("ada"); return c
def _again(): c = _c(); return c.case_for("ada"), c.case_for("ada")
def _closed(): c = _c(); a = c.case_for("ada"); c.close(a); return a, c.case_for("ada")
def _kept(): c = _c(); c.save(1, [{"role": "user", "content": "hi"}]); return Casebook(c.db).load(1)
def _given(): c = _c(); c.give(1, {"why": "legal"}); return c.state(1), c.waiting()
=== hint
`AND state != 'closed'` in the search, and `SET state = 'person', note = ?`.
=== solution
import json

class Casebook:
    def __init__(self, db):
        self.db = db
        db.execute("CREATE TABLE IF NOT EXISTS cases (id INTEGER PRIMARY KEY, customer TEXT, state TEXT, messages TEXT, note TEXT)")

    def case_for(self, customer: str) -> int:
        row = self.db.execute("SELECT id FROM cases WHERE customer = ? AND state != 'closed' ORDER BY id", (customer,)).fetchone()
        if row:
            return row[0]
        with self.db:
            return self.db.execute("INSERT INTO cases (customer, state, messages) VALUES (?, 'open', '[]')", (customer,)).lastrowid

    def load(self, case: int) -> list[dict]:
        return json.loads(self.db.execute("SELECT messages FROM cases WHERE id = ?", (case,)).fetchone()[0])

    def save(self, case: int, messages: list[dict]) -> None:
        with self.db:
            self.db.execute("UPDATE cases SET messages = ? WHERE id = ?", (json.dumps(messages), case))

    def state(self, case: int) -> str:
        return self.db.execute("SELECT state FROM cases WHERE id = ?", (case,)).fetchone()[0]

    def give(self, case: int, note: dict) -> None:
        with self.db:
            self.db.execute("UPDATE cases SET state = 'person', note = ? WHERE id = ?", (json.dumps(note), case))

    def waiting(self) -> list[tuple]:
        rows = self.db.execute("SELECT id, customer, note FROM cases WHERE state = 'person' ORDER BY id")
        return [(i, customer, json.loads(note)) for i, customer, note in rows]

    def close(self, case: int) -> None:
        with self.db:
            self.db.execute("UPDATE cases SET state = 'closed' WHERE id = ?", (case,))
```
