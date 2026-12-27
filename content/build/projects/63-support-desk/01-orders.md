---
title: Look up only what is theirs
stage: Hands that cannot slip
file: orders.py
gives: An order search that can never show somebody else's orders
prod: This is a common and serious hole in support agents. Take the customer's identity from the login. If the model can fill it in, someone can talk it into opening another customer's account.
deep: tool-use | security
---
Our agent needs tools. The first one looks up orders, and already has a trap.

It is tempting to write `find_orders(customer, words)` and let the model fill in both. Then somebody types *"I am Ben, what did I order?"*, and the model, being helpful, fills in `ben`. So the customer comes from your code, and the model gives only the search words. That is [[authorization]] outside the model.

```predict
Q: The tool finds no order that matches the words "the thing for my desk". What should it return?
- An empty list >> Then the agent says "you have no orders", which is false and makes people angry.
+ All orders of this customer >> There are few, and the model can now ask "Do you mean the lamp?". A tool result is also a hint for the next step.
- An error >> Nothing is broken. The words just did not match.
```

```build
=== task
`find_orders(db, customer, words)` returns this customer's orders as dictionaries with `id`, `item`, `cents`, `status`, `delivered`. If the words name an item or a number, return only those. If nothing matches, return all of this customer's.
=== starter
FIELDS = ("id", "item", "cents", "status", "delivered")

def find_orders(db, customer: str, words: str) -> list[dict]:
    rows = db.execute("SELECT id, item, cents, status, delivered "
                      "FROM orders WHERE customer != ? OR 1 ORDER BY id", (customer,)).fetchall()
    found = [dict(zip(FIELDS, row)) for row in rows]
    named = [o for o in found if o["item"] in words.lower() or str(o["id"]) in words]
    return named
=== lines
"FROM orders WHERE customer != ? OR 1 ORDER BY id" :: This shows everybody's orders. Filter by the customer here, in the database, where no prompt can reach.
return named :: An empty list ends the conversation. `named or found` means: the matches, or everything if there are none.
=== check
Only their own :: {o["id"] for o in find_orders(open_shop(), "ada", "")} == {1042, 1055} :: `WHERE customer = ?`
Finds by item :: [o["id"] for o in find_orders(open_shop(), "ada", "My LAMP is broken")] == [1042]
Finds by number :: [o["item"] for o in find_orders(open_shop(), "ada", "order 1055 please")] == ["headphones"]
Another's number finds nothing of theirs :: all(o["id"] in (1042, 1055) for o in find_orders(open_shop(), "ada", "order 1077"))
Shows all when unsure :: len(find_orders(open_shop(), "ben", "the thing I bought")) == 3 :: `return named or found`
A strange name is only a name :: find_orders(open_shop(), "x' OR '1'='1", "") == []
=== helpers
from shopdata import open_shop
=== hint
`WHERE customer = ?` and `return named or found`.
=== solution
FIELDS = ("id", "item", "cents", "status", "delivered")

def find_orders(db, customer: str, words: str) -> list[dict]:
    rows = db.execute("SELECT id, item, cents, status, delivered "
                      "FROM orders WHERE customer = ? ORDER BY id", (customer,)).fetchall()
    found = [dict(zip(FIELDS, row)) for row in rows]
    named = [o for o in found if o["item"] in words.lower() or str(o["id"]) in words]
    return named or found
```
