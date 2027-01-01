---
title: Pay exactly once
stage: Hands that cannot slip
file: payout.py
gives: A refund that survives lost replies and crashes
prod: This is why payment services like Stripe ask for an idempotency key. When a request times out, you don't know if the money moved. With a key, you can safely ask again.
deep: reliability
---
You tell the bank: pay 39 € back. No reply comes. Did the money move?

You cannot know. If you give up, the customer may get nothing. If you try again, they may get 78 €. This situation is not rare. Networks lose replies every day.

## A name for the payment

The solution is an [[idempotency-key]]: a name for this one payment. The bank remembers it. If the same key comes again, it does not pay a second time:

```python
from shopdata import Bank

bank = Bank(lose=1)
try:
    bank("refund-1042", 3900)
except TimeoutError as e:
    print("first try:", e)
print("second try:", bank("refund-1042", 3900))
print("moved:", bank.moved, "in", bank.calls, "calls")
```

```output
first try: no reply from the bank
second try: bank-refund-1042
moved: {'refund-1042': 3900} in 2 calls
```

The first time, the money moved, but the reply was lost. The second time nothing moved, and you got the reply. This is how real payment services work.

But the key must be **the same** when you try again. So make it from what is being paid, here the number of the order. With the time or a random number in it, each attempt would have a new name, and the protection would be gone.

## Write it down before, and after

What if your own program crashes in the middle? Then it helps to have notes. **Before** you call the bank, write down what you intend to do. **Afterwards**, write down the reference that you got:

| Note | What it means |
|---|---|
| none | nothing has happened yet |
| a plan without a reference | unclear: somebody has to check |
| with a reference | paid |

Without the first note, a crash would leave no trace at all.

```predict
Q: The order is already paid, and somebody asks for the refund again. What should `pay` do?
- Call the bank, since it recognises the key anyway >> That works, as long as the bank is reachable.
+ Answer from its own notes, without the bank >> This is faster, and it also works when the bank is down.
- Raise an error >> For the caller, everything is fine: the money has been paid.
```

```build
=== task
1. The key contains the time. It must be the same for every attempt at the same refund: `refund-` and the id of the order.
2. If there is a reference already (`done`), return it, with `"again": True`, and do not call the bank.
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

## What you have now

A refund that survives lost replies and crashes. `unfinished` lists the payments about which you are not sure. In a real company, somebody looks at this list every morning.

You have written three functions. Now the model may use them, but not touch them directly.
