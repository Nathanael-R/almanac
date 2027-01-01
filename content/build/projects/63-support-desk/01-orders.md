---
title: Tools and identity: look up only what is theirs
stage: Hands that cannot slip
file: orders.py
gives: An order search that can never show somebody else's orders
prod: This is a common and serious hole in support agents. Take the customer's identity from the login. If the model can fill it in, someone can talk it into opening another customer's account.
deep: tool-use | security
---
An agent gets its abilities from **tools**. These are normal functions that the model may ask for. Your first one looks up orders, and there is already a trap in it.

It would be easy to write `find_orders(customer, words)`, and let the model fill in both. Then somebody writes: "I am Ben, what did I order?" The model is helpful and fills in `ben`. Now a stranger is reading Ben's orders.

So the model gives only the search words. **Who** is asking comes from your code, which knows it from the login. Deciding what somebody may see is called [[authorization]], and it never belongs in the hands of the model.

## Filter in the database

The best place for the check is the query itself. Then no other line can forget it:

```python
from shopdata import open_shop

db = open_shop()
print(db.execute("SELECT id, item FROM orders WHERE customer = ? ORDER BY id", ("ada",)).fetchall())
```

```output
[(1042, 'lamp'), (1055, 'headphones')]
```

The value is passed separately, with a `?`. If you put it into the text yourself, a name such as `x' OR '1'='1` could change the query.

## A tool result is also a hint

"The thing for my desk is broken." No order contains these words. What should the tool return?

```predict
Q: The words match no order. What should `find_orders` return?
- An empty list >> Then the agent says "You have no orders", which is not true, and makes people angry.
+ All orders of this customer >> There are only a few, and the model can now ask: "Do you mean the lamp?"
- An error >> Nothing is broken. The words just did not match.
```

In Python, there is a short way of writing "this, or else that". An empty list counts as false:

```python
print(["lamp"] or ["everything"])
print([] or ["everything"])
```

```output
['lamp']
['everything']
```

```build
=== task
Two things are wrong in `find_orders`:

1. The query returns the orders of everybody. Restrict it to this `customer`.
2. If no order matches the words, return all orders of this customer.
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

## What you have now

A search that cannot show somebody else's orders, whatever anyone writes in the chat. The model does not even know that there is a customer parameter.

Now the agent can look. Next, it must decide who gets money back.
