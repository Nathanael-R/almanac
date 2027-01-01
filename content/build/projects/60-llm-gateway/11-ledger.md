---
title: Budgets: reserve first, then settle
stage: Nobody spends it all
file: ledger.py
gives: A budget that holds, even with a hundred requests at the same time
prod: Hotels do this when they hold money on your card. The line to look at is `UPDATE ... WHERE`, because it checks and changes in **one** step. If you `SELECT` first and `UPDATE` after, two servers can both spend the last dollar, and you'll never see it happen on your laptop.
deep: cost-and-latency#Budgets that act | reliability#Do it once
---
You know what a request has cost only at the **end**, when the answer is written. If you ask "is there any money left?" at the beginning and book the amount at the end, there is a gap. A hundred requests running at the same time all see the same free dollar.

Hotels solve this in a simple way. On arrival, they block an amount on your card. On departure, they charge what it really cost, and release the rest.

- **reserve**: block the most that it could cost.
- **settle**: book the real price, and free the rest.

```python
cap, spent, held = 100, 0, 0
held += 80
print("free while running:", cap - spent - held)
held -= 80
spent += 25
print("free afterwards:   ", cap - spent - held)
```

```output
free while running: 20
free afterwards:    75
```

## Check and change in one step

```predict
Q: Two requests arrive together. One dollar is left, and each could cost 80 cents. The code reads the balance, compares, then writes. What can happen?
- The second is refused >> Only if the first has finished writing before the second reads.
+ Both read "one dollar left", and both go through >> A [[race-condition]]. The gap between reading and writing is short, but with enough traffic somebody always falls into it.
- The database reports an error >> It does not know that your two statements belong together. You have to tell it.
```

In a database, the condition can be part of the change itself. `rowcount` then says whether it matched:

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.execute("create table budget (team text, cap int, spent int, held int)")
db.execute("insert into budget values ('search', 100, 0, 0)")
for amount in [80, 80]:
    done = db.execute("update budget set held = held + ? where team = 'search' and spent + held + ? <= cap", (amount, amount))
    print(amount, "->", "reserved" if done.rowcount == 1 else "refused")
```

```output
80 -> reserved
80 -> refused
```

There is no gap here any more. Nobody can slip in between the question and the change.

## Two things that go wrong

**Settled twice.** If an error leads to a second call, the price must not be booked again. So close the ticket first, with the condition "only if it is still open", and stop if nothing matched. That makes it [[idempotency|idempotent]].

**Never settled.** If a server crashes in the middle, the money stays blocked for ever. So old reservations are closed after a while. At the full amount, because perhaps the provider did answer. If you are not sure about money, assume that it is gone.

```build
=== task
The two tables are given. Complete `Ledger`:

1. `reserve(team, amount)`: one `update` with the condition, as in the example. If nothing matched, return `None`. Otherwise add a row to `hold`, and return its id as a ticket.
2. `settle(ticket, real)`: close the ticket, only if it is open. If it was not, stop. Then lower `held` by the reserved amount, and raise `spent` by the real one.
3. `expire(seconds)`: settle all open tickets that are older, at their full amount. Return how many there were.
=== starter
import threading

SCHEMA = """
create table if not exists budget (team text primary key, cap integer not null, spent integer not null default 0, held integer not null default 0);
create table if not exists hold (id integer primary key, team text not null, amount integer not null, at real not null, open integer not null default 1);
"""

class Ledger:
    def __init__(self, db, clock):
        self.db, self.clock, self.lock = db, clock, threading.Lock()
        db.executescript(SCHEMA)

    def set_cap(self, team: str, cap: int) -> None:
        with self.lock, self.db:
            self.db.execute("insert into budget (team, cap) values (?, ?) on conflict (team) do update set cap = excluded.cap", (team, cap))

    def left(self, team: str) -> int:
        with self.lock:
            row = self.db.execute("select cap - spent - held from budget where team = ?", (team,)).fetchone()
        return row[0] if row else 0

    def reserve(self, team: str, amount: int) -> int | None:
        if self.left(team) < amount:
            return None
        with self.lock, self.db:
            self.db.execute("update budget set held = held + ? where team = ?", (amount, team))
            return self.db.execute("insert into hold (team, amount, at) values (?, ?, ?)", (team, amount, self.clock())).lastrowid

    def settle(self, ticket: int, real: int) -> None:
        with self.lock, self.db:
            team, amount = self.db.execute("select team, amount from hold where id = ?", (ticket,)).fetchone()
            self.db.execute("update budget set held = held - ?, spent = spent + ? where team = ?", (amount, real, team))

    def expire(self, seconds: float) -> int:
        return 0
=== lines
if self.left(team) < amount: :: Read first, write later: the gap from the question above. Move the condition into the `where` of the `update`, then look at `rowcount`: 1 means you got it, 0 means there was not enough.
select team, amount from hold where id = ? :: Never looks at `open`, so a repeated settle is booked again. Close the ticket first with `update hold set open = 0 where id = ? and open = 1`, and stop if `rowcount` is 0. That makes it [[idempotency|idempotent]].
return 0 :: If a server crashes between reserve and settle, that money stays held for ever. After a few crashes a team with a full budget is refused, and nobody can see why.
=== check
Holds count :: _run() == [True, False]
The rest comes back :: _settled() == 9_000_000
Settling twice counts once :: _settled(2) == 9_000_000
The check is inside the update :: _race() is None
Teams are apart :: _teams() == 10_000_000
A team without a budget gets nothing :: _l().reserve("strangers", 1) is None
A new cap keeps what was spent :: _cap() == 19_000_000
Lost tickets are closed :: _lost() == (1, 4_000_000)
=== helpers
from world import Clock, open_db
def _l(c=None):
    l = Ledger(open_db(), c or Clock(0.0)); l.set_cap("a", 10_000_000); l.set_cap("b", 10_000_000); return l
def _run():
    l = _l(); return [l.reserve("a", 6_000_000) is not None for _ in range(2)]
def _settled(times=1):
    l = _l(); t = l.reserve("a", 6_000_000)
    for _ in range(times): l.settle(t, 1_000_000)
    return l.left("a")
def _race():
    l = _l(); l.left = lambda team: 10_000_000
    l.reserve("a", 6_000_000); return l.reserve("a", 6_000_000)
def _teams():
    l = _l(); l.reserve("a", 9_000_000); return l.left("b")
def _cap():
    l = _l(); l.settle(l.reserve("a", 2_000_000), 1_000_000); l.set_cap("a", 20_000_000); return l.left("a")
def _lost():
    c = Clock(0.0); l = _l(c); l.reserve("a", 6_000_000); c.sleep(700); t = l.reserve("a", 1_000_000); n = l.expire(600); l.settle(t, 0); return n, l.left("a")
=== hint
`expire`: select the ids and amounts of open holds with `at < ?`, then call `self.settle(id, amount)` for each, outside the lock. A `threading.Lock` cannot be taken twice by the same thread.
=== solution
import threading

SCHEMA = """
create table if not exists budget (team text primary key, cap integer not null, spent integer not null default 0, held integer not null default 0);
create table if not exists hold (id integer primary key, team text not null, amount integer not null, at real not null, open integer not null default 1);
"""

class Ledger:
    def __init__(self, db, clock):
        self.db, self.clock, self.lock = db, clock, threading.Lock()
        db.executescript(SCHEMA)

    def set_cap(self, team: str, cap: int) -> None:
        with self.lock, self.db:
            self.db.execute("insert into budget (team, cap) values (?, ?) on conflict (team) do update set cap = excluded.cap", (team, cap))

    def left(self, team: str) -> int:
        with self.lock:
            row = self.db.execute("select cap - spent - held from budget where team = ?", (team,)).fetchone()
        return row[0] if row else 0

    def reserve(self, team: str, amount: int) -> int | None:
        with self.lock, self.db:
            got = self.db.execute("update budget set held = held + ? where team = ? and spent + held + ? <= cap", (amount, team, amount))
            if got.rowcount == 0:
                return None
            return self.db.execute("insert into hold (team, amount, at) values (?, ?, ?)", (team, amount, self.clock())).lastrowid

    def settle(self, ticket: int, real: int) -> None:
        with self.lock, self.db:
            if self.db.execute("update hold set open = 0 where id = ? and open = 1", (ticket,)).rowcount == 0:
                return
            team, amount = self.db.execute("select team, amount from hold where id = ?", (ticket,)).fetchone()
            self.db.execute("update budget set held = held - ?, spent = spent + ? where team = ?", (amount, real, team))

    def expire(self, seconds: float) -> int:
        with self.lock:
            old = self.db.execute("select id, amount from hold where open = 1 and at < ?", (self.clock() - seconds,)).fetchall()
        for ticket, amount in old:
            self.settle(ticket, amount)
        return len(old)
```

## What you have now

A budget that holds even with a hundred requests at the same time. `with self.db` is a [[transaction]]: both statements happen, or neither.

A budget protects the month. It does not protect the next minute.
