---
title: Pay exactly once
stage: Hands that cannot slip
file: payout.py
gives: A refund that survives lost replies and crashes
prod: This is why payment services like Stripe ask for an idempotency key. When a request times out, you don't know if the money moved. With a key, you can safely ask again.
deep: reliability
---
You tell the bank to pay 39 €. No reply. Did the money move?

You cannot know. If you give up, the customer may get nothing. If you try again, they may get 78 €. The way out is an [[idempotency-key]]: a name for this one payment. The bank remembers it, and the same key never pays twice.

Two details make it safe:

1. The key comes from **what** is paid (`refund-1042`), not from the time or a random number. A repeat after a crash must find the same key.
2. Write down the plan **before** calling the bank, and the result **after**. A row without a result is a payment that someone must look at.

```build
=== task
`pay(db, order, bank)` notes the payment, calls `bank(key, cents)`, stores the reference, sets the order to `refunded`, and returns `{"ref", "again"}`. If it is already paid, return the old reference with `again` True and do not call the bank. `unfinished(db)` lists the keys without a reference.
=== starter
import time

def pay(db, order: dict, bank) -> dict:
    key = f"refund-{order['id']}-{time.time_ns()}"
    with db:
        db.execute("INSERT OR IGNORE INTO payouts VALUES (?, ?, ?, NULL)", (key, order["id"], order["cents"]))
    done = db.execute("SELECT ref FROM payouts WHERE key = ?", (key,)).fetchone()[0]
    if False:
        return {"ref": done, "again": True}
    ref = bank(key, order["cents"])
    with db:
        db.execute("UPDATE payouts SET ref = ? WHERE key = ?", (ref, key))
        db.execute("UPDATE orders SET status = 'refunded' WHERE id = ?", (order["id"],))
    return {"ref": ref, "again": False}

def unfinished(db) -> list[str]:
    return [key for (key,) in db.execute("SELECT key FROM payouts WHERE ref IS NULL ORDER BY key")]
=== lines
key = f"refund-{order['id']}-{time.time_ns()}" :: A new key every time, so the bank sees two different payments. The key must be the same for the same refund.
if False: :: Already paid? Then answer from your own notes. It saves a call and works when the bank is down.
=== check
Pays :: _pay()[0]["ref"] == "bank-refund-1042" and _pay()[1].moved == {"refund-1042": 3900} :: the same key every time
The order is marked :: _status() == "refunded"
A second call moves nothing :: _twice() == (True, 1)
A lost reply is not a second payment :: _lost() == 3900
A lost reply leaves a note :: _open() == ["refund-1042"]
=== helpers
from shopdata import open_shop, Bank
O = {"id": 1042, "cents": 3900}
def _pay(): db, b = open_shop(), Bank(); return pay(db, O, b), b
def _status(): db = open_shop(); pay(db, O, Bank()); return db.execute("SELECT status FROM orders WHERE id = 1042").fetchone()[0]
def _twice(): db, b = open_shop(), Bank(); pay(db, O, b); return pay(db, O, b)["again"], b.calls
def _lost():
    db, b = open_shop(), Bank(lose=1)
    try: pay(db, O, b)
    except TimeoutError: pay(db, O, b)
    return sum(b.moved.values())
def _open():
    db = open_shop()
    try: pay(db, O, Bank(lose=1))
    except TimeoutError: return unfinished(db)
=== hint
`key = f"refund-{order['id']}"` and `if done:`.
=== solution
import time

def pay(db, order: dict, bank) -> dict:
    key = f"refund-{order['id']}"
    with db:
        db.execute("INSERT OR IGNORE INTO payouts VALUES (?, ?, ?, NULL)", (key, order["id"], order["cents"]))
    done = db.execute("SELECT ref FROM payouts WHERE key = ?", (key,)).fetchone()[0]
    if done:
        return {"ref": done, "again": True}
    ref = bank(key, order["cents"])
    with db:
        db.execute("UPDATE payouts SET ref = ? WHERE key = ?", (ref, key))
        db.execute("UPDATE orders SET status = 'refunded' WHERE id = ?", (order["id"],))
    return {"ref": ref, "again": False}

def unfinished(db) -> list[str]:
    return [key for (key,) in db.execute("SELECT key FROM payouts WHERE ref IS NULL ORDER BY key")]
```
