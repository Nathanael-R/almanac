---
title: Store every case
stage: A desk that is open
file: casebook.py
gives: Conversations that survive a restart and wait for a colleague
prod: Don't keep conversations in a server's memory. You'll have several servers, and any of them can restart at any time. A service that works this way is called stateless.
deep: python-and-services
---
Ten seconds may pass between two messages of a customer, or two days. In the meantime, the server may have been restarted, or the next message arrives at a different one. If the conversation were only in memory, the agent would ask: "How can I help you?"

So everything goes into the database after each turn, and is read again before the next one. The server itself remembers nothing. It is called [[stateless]], and that is a compliment: you can start and stop as many as you like.

## A list in a table

A conversation is a list of dictionaries. A table has columns with simple values. The easiest way is to store the list as JSON text:

```python
import json

messages = [{"role": "user", "content": "hi"}]
stored = json.dumps(messages)
print(type(stored).__name__, stored)
print(json.loads(stored) == messages)
```

```output
str [{"role": "user", "content": "hi"}]
True
```

## A case has a state

| State | Who answers |
|---|---|
| `open` | the agent |
| `person` | a colleague |
| `closed` | nobody, it is finished |

The state decides what happens with the next message. When a customer writes, look for their case that is **not** closed. If there is none, start a new one. In SQL, "not equal" is `!=`:

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.execute("create table cases (id integer primary key, customer text, state text)")
db.executemany("insert into cases (customer, state) values (?, ?)", [("ada", "closed"), ("ada", "open")])
print(db.execute("select id, state from cases where customer = 'ada' and state != 'closed'").fetchall())
```

```output
[(2, 'open')]
```

```predict
Q: A case is given to a colleague, but its state stays `open`. What does the customer experience?
- Nothing special >> The agent still feels responsible.
+ Two answers: one from the agent, and a different one from the colleague >> Both talk, and neither knows about the other. The state is what tells the agent to be quiet.
- No answer at all >> Rather one too many.
```

```build
=== task
1. `case_for` must not find closed cases.
2. `give` must also set the state to `person`.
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

## What you have now

Conversations that survive a restart and wait for a colleague. `waiting()` is their list of work, the oldest first.

All the parts exist. In the next lesson they become one method.
