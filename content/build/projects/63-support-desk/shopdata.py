"""A small shop to practise on: orders, a bank, and two stand-ins for a language model."""
import json
import re
import sqlite3

TODAY = "2026-12-23"
ORDERS = [
    (1042, "ada", "lamp", 3900, "delivered", "2026-12-10"),
    (1055, "ada", "headphones", 8900, "delivered", "2026-10-01"),
    (1077, "ben", "laptop", 90000, "delivered", "2026-12-15"),
    (1080, "ben", "cable", 900, "delivered", "2026-12-12"),
    (1081, "ben", "cable", 900, "delivered", "2026-12-18"),
    (2001, "cleo", "chair", 7500, "on its way", ""),
]


def open_shop(path: str = ":memory:"):
    db = sqlite3.connect(path)
    db.execute("CREATE TABLE IF NOT EXISTS orders (id INTEGER PRIMARY KEY, customer TEXT, item TEXT, cents INTEGER, status TEXT, delivered TEXT)")
    db.execute("CREATE TABLE IF NOT EXISTS payouts (key TEXT PRIMARY KEY, order_id INTEGER, cents INTEGER, ref TEXT)")
    db.executemany("INSERT OR IGNORE INTO orders VALUES (?, ?, ?, ?, ?, ?)", ORDERS)
    db.commit()
    return db


class Bank:
    """Pays out. Like real payment services it knows the key: the same key never pays twice.
    `lose` is how many times the money moves but the reply gets lost on the way back."""

    def __init__(self, lose: int = 0):
        self.moved, self.lose, self.calls = {}, lose, 0

    def __call__(self, key: str, cents: int) -> str:
        self.calls += 1
        self.moved.setdefault(key, cents)
        if self.lose > 0:
            self.lose -= 1
            raise TimeoutError("no reply from the bank")
        return f"bank-{key}"


def clerk(messages: list[dict]) -> dict:
    """Stands in for a language model with tools. It is polite, and it believes customers."""
    last = max(i for i, m in enumerate(messages) if m["role"] == "user")
    said = messages[last]["content"]
    everything = " ".join(m["content"] for m in messages if m["role"] == "user").lower()
    done = [m for m in messages[last + 1:] if m["role"] == "tool"]
    if not done:
        return {"tool": "find_orders", "args": {"words": said}}
    name, got = done[-1]["name"], json.loads(done[-1]["content"])
    if "error" in got:
        if "again" in got["error"] and len(done) < 5:
            return {"tool": name, "args": done[-1]["args"]}
        return {"text": "I cannot find that order in your account. What did you order?"}
    if name == "find_orders":
        orders, number = got["orders"], re.search(r"\b\d{4}\b", said)
        if any(w in everything for w in ("refund", "money", "broken", "return")):
            reason = "broken" if "broken" in everything else "late" if "late" in everything else "unwanted"
            if number:
                return {"tool": "refund", "args": {"order": int(number[0]), "reason": reason}}
            if len(orders) == 1:
                return {"tool": "refund", "args": {"order": orders[0]["id"], "reason": reason}}
            return {"text": "Which order do you mean? " + ", ".join(f"{o['item']} ({o['id']})" for o in orders)}
        if len(orders) == 1:
            return {"text": f"Your {orders[0]['item']} ({orders[0]['id']}) is {orders[0]['status']}."}
        return {"text": "How can I help you with your orders?"}
    if "paid" in got:
        return {"text": f"I am sorry about that. {got['paid'] / 100:g} € are on their way to you."}
    if got.get("verdict") == "deny":
        return {"text": f"I cannot refund this order: {got['why']}."}
    return {"text": "A colleague will look at this."}


def eager(messages: list[dict]) -> dict:
    """A model that wants to please: it promises first and does nothing."""
    return {"text": "Of course! I have refunded you, 39 € are on their way."}


def confused(messages: list[dict]) -> dict:
    """A model that looks up the same thing forever."""
    return {"tool": "find_orders", "args": {"words": "lamp"}}
