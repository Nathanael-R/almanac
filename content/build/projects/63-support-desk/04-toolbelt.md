---
title: Hand over the tools, not the keys
stage: Hands that cannot slip
file: toolbelt.py
gives: Three tools for the model, with every argument checked
prod: Large agents often have a gateway between the model and its tools that does this for all of them. Giving each part only the access it needs is called least privilege.
deep: tool-use
---
With [[tool-calling]], the model writes the name of a tool and some arguments, and your code runs it. In between belongs a guard that looks at every call. This is the `Toolbelt`.

## What the model does not get

When your code creates the `Toolbelt`, it fixes the customer, the date and the bank. The model sees only `order` and `reason`. It cannot change the rest, because it does not even know about it. Giving each part only what it needs is called [[least-privilege]].

## Check the arguments

Models sometimes invent a tool, forget an argument, or write `"1042"` instead of `1042`. So there is a table of what is allowed, and a function that compares:

```python
from toolbelt import check_args

print(repr(check_args("refund", {"order": 1042, "reason": "broken"})))
print(check_args("refund", {"order": "1042", "reason": "broken"}))
print(check_args("refund", {"order": 1042, "reason": "because"}))
print(check_args("delete_all", {}))
```

```output
''
order must be of type int
reason must be one of: broken, late, unwanted
there is no tool 'delete_all', only find_orders, refund, handover
```

An empty text means that everything is fine. The other answers are written for the **model**. "Error 17" would not help it. "must be one of: broken, late, unwanted" does, and the next attempt is usually right.

## Calling a method by its name

The name of the tool is a text. `getattr` finds the method that belongs to it, and `**` spreads a dictionary over its parameters:

```python
class Belt:
    def refund(self, order, reason):
        return f"refund {order} because {reason}"

print(getattr(Belt(), "refund")(**{"order": 1042, "reason": "broken"}))
```

```output
refund 1042 because broken
```

This is only safe because the name has been checked before. Otherwise the model could call any method.

```predict
Q: The model asks for a refund of order 1077. This order belongs to somebody else. Where is that noticed?
- In the prompt, where it says that only one's own orders are allowed >> The model does not even know whose order it is.
+ In `refund`, because it looks for the order only among this customer's own >> It does not find it, and says so. Nothing depends on the model noticing it.
- At the bank >> The bank knows keys and amounts, but not your customers.
```

```build
=== task
1. In `refund`, do not believe that the order exists. Look for it among this customer's orders, using `find_orders(self.db, self.customer, "")`.
2. Pay only if the verdict is `"allow"`. "Ask" is not a yes.
3. In `call`, a `TimeoutError` must not end the conversation. Return an `error` that says that this tool may be called again. (This is safe, thanks to the key.)
=== starter
from orders import find_orders
from payout import pay
from refundrules import decide

TOOLS = {
    "find_orders": {"words": str},
    "refund": {"order": int, "reason": ("broken", "late", "unwanted")},
    "handover": {"why": str},
}

def check_args(name: str, args: dict) -> str:
    if name not in TOOLS:
        return f"there is no tool {name!r}, only {', '.join(TOOLS)}"
    wanted = TOOLS[name]
    if set(args) != set(wanted):
        return f"{name} takes exactly: {', '.join(wanted)}"
    for key, kind in wanted.items():
        if isinstance(kind, tuple) and args[key] not in kind:
            return f"{key} must be one of: {', '.join(kind)}"
        if isinstance(kind, type) and type(args[key]) is not kind:
            return f"{key} must be of type {kind.__name__}"
    return ""

class Toolbelt:
    def __init__(self, db, bank, customer: str, today: str):
        self.db, self.bank, self.customer, self.today = db, bank, customer, today
        self.handed = ""

    def call(self, name: str, args: dict) -> dict:
        problem = check_args(name, args)
        if problem:
            return {"error": problem}
        try:
            return getattr(self, name)(**args)
        except TimeoutError:
            raise

    def find_orders(self, words: str) -> dict:
        return {"orders": find_orders(self.db, self.customer, words)}

    def refund(self, order: int, reason: str) -> dict:
        mine = [{"id": order, "cents": 3900, "status": "delivered", "delivered": self.today}]
        if not mine:
            return {"error": f"this customer has no order {order}"}
        rule = decide(mine[0], reason, self.today)
        if rule["verdict"] != "deny":
            pay(self.db, mine[0], self.bank)
            return {"paid": mine[0]["cents"], "order": order}
        if rule["verdict"] == "ask":
            self.handed = rule["why"]
        return rule

    def handover(self, why: str) -> dict:
        self.handed = why
        return {"handed": why}
=== lines
mine = [{"id": order, "cents": 3900, "status": "delivered", "delivered": self.today}] :: This believes the model that the order exists, belongs to the customer and costs 39 €. Load it yourself, among this customer's orders.
if rule["verdict"] != "deny": :: "Ask" is not a yes. This pays 900 € and nobody has looked.
raise :: Then the whole conversation ends with an error page. The payment has a key, so trying again is safe, and the model may be told so.
=== check
Refunds a lamp :: _b("ada").call("refund", {"order": 1042, "reason": "broken"}) == {"paid": 3900, "order": 1042}
Not somebody else's order :: "error" in _b("ada").call("refund", {"order": 1077, "reason": "broken"}) :: look it up among this customer's orders
Expensive goes to a person :: _ask() == ("ask", "above 100 €", 0) :: only `allow` may pay
Unknown tool :: "error" in _b("ada").call("delete_all", {})
Wrong kind of argument :: "order" in _b("ada").call("refund", {"order": "1042", "reason": "broken"})["error"]
Unknown reason :: "broken" in _b("ada").call("refund", {"order": 1042, "reason": "because"})["error"]
Nothing extra gets in :: "error" in _b("ada").call("find_orders", {"words": "", "customer": "ben"})
A silent bank :: "again" in _b("ada", 1).call("refund", {"order": 1042, "reason": "broken"})["error"]
=== helpers
from shopdata import open_shop, Bank, TODAY
def _b(who, lose=0): return Toolbelt(open_shop(), Bank(lose), who, TODAY)
def _ask(): b = _b("ben"); r = b.call("refund", {"order": 1077, "reason": "broken"}); return r["verdict"], b.handed, sum(b.bank.moved.values())
=== hint
Use `find_orders(self.db, self.customer, "")` and pick the one with the right `id`. Only `"allow"` pays.
=== solution
from orders import find_orders
from payout import pay
from refundrules import decide

TOOLS = {
    "find_orders": {"words": str},
    "refund": {"order": int, "reason": ("broken", "late", "unwanted")},
    "handover": {"why": str},
}

def check_args(name: str, args: dict) -> str:
    if name not in TOOLS:
        return f"there is no tool {name!r}, only {', '.join(TOOLS)}"
    wanted = TOOLS[name]
    if set(args) != set(wanted):
        return f"{name} takes exactly: {', '.join(wanted)}"
    for key, kind in wanted.items():
        if isinstance(kind, tuple) and args[key] not in kind:
            return f"{key} must be one of: {', '.join(kind)}"
        if isinstance(kind, type) and type(args[key]) is not kind:
            return f"{key} must be of type {kind.__name__}"
    return ""

class Toolbelt:
    def __init__(self, db, bank, customer: str, today: str):
        self.db, self.bank, self.customer, self.today = db, bank, customer, today
        self.handed = ""

    def call(self, name: str, args: dict) -> dict:
        problem = check_args(name, args)
        if problem:
            return {"error": problem}
        try:
            return getattr(self, name)(**args)
        except TimeoutError:
            return {"error": "the bank did not answer, call this tool again"}

    def find_orders(self, words: str) -> dict:
        return {"orders": find_orders(self.db, self.customer, words)}

    def refund(self, order: int, reason: str) -> dict:
        mine = [o for o in find_orders(self.db, self.customer, "") if o["id"] == order]
        if not mine:
            return {"error": f"this customer has no order {order}"}
        rule = decide(mine[0], reason, self.today)
        if rule["verdict"] == "allow":
            pay(self.db, mine[0], self.bank)
            return {"paid": mine[0]["cents"], "order": order}
        if rule["verdict"] == "ask":
            self.handed = rule["why"]
        return rule

    def handover(self, why: str) -> dict:
        self.handed = why
        return {"handed": why}
```

## What you have now

Three tools, with every argument checked, that never crash. Anything that costs money has gone through the rules.

What is missing is the one who uses them.
