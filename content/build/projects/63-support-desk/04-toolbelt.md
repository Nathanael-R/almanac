---
title: Hand over the tools, not the keys
stage: Hands that cannot slip
file: toolbelt.py
gives: Three tools for the model, with every argument checked
prod: Large agents often have a gateway between the model and its tools that does this for all of them. Giving each part only the access it needs is called least privilege.
deep: tool-use
---
Now we put the three parts behind [[tool-calling]]. The model sees names and arguments. It does not see the customer, the date or the bank. Those are fixed when your code creates the `Toolbelt`. This is [[least-privilege]].

Models sometimes invent a tool, forget an argument, or write `"1042"` instead of `1042`. Check first, and answer with a sentence that helps the model to do better.

```build
=== task
`check_args(name, args)` returns a problem as text, or `""`. `Toolbelt.call(name, args)` always returns a dictionary and never crashes. `refund` finds the order among this customer's, asks `decide`, and pays only for `allow`. For `ask` it remembers why in `self.handed`.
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
