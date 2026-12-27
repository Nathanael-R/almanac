---
title: Reserve, then settle
stage: Nobody spends it all
file: ledger.py
gives: A budget that holds, even with a hundred requests at the same time
prod: Hotels do this when they hold money on your card. The line to look at is `UPDATE ... WHERE`, because it checks and changes in **one** step. If you `SELECT` first and `UPDATE` after, two servers can both spend the last dollar, and you'll never see it happen on your laptop.
deep: cost-and-latency#Budgets that act | reliability#Do it once
---
You know what a request costs only at the **end**, when the answer is written. If you ask "is there money left?" at the start and book at the end, a hundred requests that run together all see the same free dollar.

So: **reserve** the most it could cost. Afterwards **settle** the real amount, and the rest is free again.

```predict
Q: Two requests arrive together. One dollar is left, each could cost 80 cents. The code reads the balance, compares, then writes. What can happen?
- The second is refused >> Only if the first has finished writing before the second reads.
+ Both read "one dollar left", and both go through >> A [[race-condition]]. The gap between reading and writing is short, and with enough traffic someone always falls into it.
- The database reports an error >> It does not know that your two statements belong together. You have to tell it.
```

```build
=== task
The two tables are given. `reserve` adds `amount` to `held` in **one** `UPDATE` that only matches if spent + held + amount fits under `cap`. It returns a ticket, or `None`. `settle` closes a ticket once: `held` goes down by the reserved amount, `spent` goes up by the real cost. A second settle does nothing. `expire` closes tickets older than `seconds` at their full amount and returns how many.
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

`with self.db` is a [[transaction]]: either both statements happen or neither does. The lock is there because several threads share one connection. With Postgres you would have a pool of connections and no lock, and the same `update` would still be safe.

**Why close lost tickets at the full amount?** We do not know what happened. Perhaps the provider did answer and will charge for it. When unsure about money, assume it is gone.
