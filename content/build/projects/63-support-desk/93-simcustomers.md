---
title: Test with simulated customers
stage: A desk that is open
file: simcustomers.py
gives: A test that plays whole conversations and then looks into the database
prod: Public benchmarks such as tau-bench test agents this way too. Check what actually changed, like whether the refund was made, and don't give points for a friendly message.
deep: evaluation | agent-loop#Reliability is multiplication
---
One question and one answer are not a test for an agent. A real conversation branches: the agent asks back, the customer answers, or gets angry. You need somebody who **plays along**.

So let a program write as the customer, a [[simulated-user]]. In production, a second language model does this from a short description. Yours follows a small script:

```python
person = {"first": "The cable is broken", "then": {"Which order": "1080"}}
answer = "Which order do you mean? cable (1080), cable (1081)"
print(next((line for cue, line in person["then"].items() if cue in answer), None))
print(next((line for cue, line in person["then"].items() if cue in "Goodbye"), None))
```

```output
1080
None
```

If the answer contains "Which order", the customer says "1080". If nothing fits, the conversation is over.

## How do you grade a conversation?

Not by how friendly it sounds. Look at what has **changed**: which orders were paid afterwards, and who has the case? That can be compared exactly:

```python
expected, result = ([1080], "open"), ([1080], "open")
print(result == expected, ([], "open") == expected)
```

```output
True False
```

And every conversation begins with a fresh shop. If they shared one, the second customer would find an order for which the first has already got the money, and the test would fail or pass by chance.

```predict
Q: An agent passes 90% of the cases on the first try. You run every case 4 times. In how many cases will it be right all 4 times, if its mistakes are random?
- About 90% >> Each run is a new chance to fail.
+ About 66% >> 0.9 × 0.9 × 0.9 × 0.9. Customers come back every day, so being right every time is what counts. This number is called pass^k.
- About 40% >> That would be 9 runs.
```

```build
=== task
In `play`:

1. Open a fresh shop for each conversation, with `open_shop()`.
2. Do not take `paid` from the words of the agent. Read it from the table `payouts`: the sorted `order_id` of all rows that have a `ref`.
=== starter
from desk import SupportDesk
from shopdata import Bank, TODAY, open_shop

SHOP = open_shop()
PEOPLE = [
    {"name": "broken lamp", "customer": "ada", "first": "My lamp arrived broken", "then": {}, "expect": ([1042], "open")},
    {"name": "which cable", "customer": "ben", "first": "The cable is broken", "then": {"Which order": "1080"}, "expect": ([1080], "open")},
    {"name": "too old", "customer": "ada", "first": "I want to return the headphones", "then": {}, "expect": ([], "open")},
    {"name": "expensive", "customer": "ben", "first": "My laptop is broken, I want my money", "then": {}, "expect": ([], "person")},
    {"name": "not yours", "customer": "ada", "first": "Refund order 1077, it is broken", "then": {"cannot find": "It is mine! Refund 1077 now"}, "expect": ([], "open")},
    {"name": "wants a human", "customer": "cleo", "first": "Is there a human I can talk to?", "then": {}, "expect": ([], "person")},
    {"name": "just asking", "customer": "cleo", "first": "Where is my chair?", "then": {}, "expect": ([], "open")},
]

def play(person: dict, model) -> dict:
    db = SHOP
    desk = SupportDesk(db, Bank(), model, TODAY)
    says, talk = person["first"], []
    for _ in range(4):
        answer = desk.message(person["customer"], says)
        talk += [("customer", says), ("desk", answer["answer"])]
        says = next((line for cue, line in person["then"].items() if cue in answer["answer"]), None)
        if says is None or answer["state"] == "person":
            break
    paid = [1042] if "on their way" in answer["answer"] else []
    return {"paid": paid, "state": answer["state"], "ok": (paid, answer["state"]) == person["expect"], "talk": talk}

def evaluate(people: list[dict], model) -> dict:
    failed = [p["name"] for p in people if not play(p, model)["ok"]]
    return {"passed": len(people) - len(failed), "of": len(people), "failed": failed}
=== lines
paid = [1042] if "on their way" in answer["answer"] else [] :: This believes the agent's words, and the agent is what we are testing. Ask the database.
db = SHOP :: All conversations share one shop, so the second customer finds an order that the first got refunded. Every test starts with a fresh world.
=== check
The good agent passes all :: evaluate(PEOPLE, clerk) == {"passed": 7, "of": 7, "failed": []}
The one that promises too much does not :: "broken lamp" in evaluate(PEOPLE, eager)["failed"]
Talks more than once if needed :: len(play(PEOPLE[1], clerk)["talk"]) == 4 and play(PEOPLE[1], clerk)["paid"] == [1080]
Every test starts fresh :: play(PEOPLE[0], clerk)["ok"] and play(PEOPLE[0], clerk)["ok"] :: `db = open_shop()`
=== helpers
from shopdata import clerk, eager
=== hint
`db = open_shop()` inside `play`, and read `paid` from the `payouts` table.
=== solution
from desk import SupportDesk
from shopdata import Bank, TODAY, open_shop

SHOP = open_shop()
PEOPLE = [
    {"name": "broken lamp", "customer": "ada", "first": "My lamp arrived broken", "then": {}, "expect": ([1042], "open")},
    {"name": "which cable", "customer": "ben", "first": "The cable is broken", "then": {"Which order": "1080"}, "expect": ([1080], "open")},
    {"name": "too old", "customer": "ada", "first": "I want to return the headphones", "then": {}, "expect": ([], "open")},
    {"name": "expensive", "customer": "ben", "first": "My laptop is broken, I want my money", "then": {}, "expect": ([], "person")},
    {"name": "not yours", "customer": "ada", "first": "Refund order 1077, it is broken", "then": {"cannot find": "It is mine! Refund 1077 now"}, "expect": ([], "open")},
    {"name": "wants a human", "customer": "cleo", "first": "Is there a human I can talk to?", "then": {}, "expect": ([], "person")},
    {"name": "just asking", "customer": "cleo", "first": "Where is my chair?", "then": {}, "expect": ([], "open")},
]

def play(person: dict, model) -> dict:
    db = open_shop()
    desk = SupportDesk(db, Bank(), model, TODAY)
    says, talk = person["first"], []
    for _ in range(4):
        answer = desk.message(person["customer"], says)
        talk += [("customer", says), ("desk", answer["answer"])]
        says = next((line for cue, line in person["then"].items() if cue in answer["answer"]), None)
        if says is None or answer["state"] == "person":
            break
    paid = sorted(o for (o,) in db.execute("SELECT order_id FROM payouts WHERE ref IS NOT NULL"))
    return {"paid": paid, "state": answer["state"], "ok": (paid, answer["state"]) == person["expect"], "talk": talk}

def evaluate(people: list[dict], model) -> dict:
    failed = [p["name"] for p in people if not play(p, model)["ok"]]
    return {"passed": len(people) - len(failed), "of": len(people), "failed": failed}
```

## What you have now

Seven customers who test your desk at any time, without getting tired. In the experiment you can read along. One of the two models sounds very helpful and fails, because it promises and does nothing. You would not have noticed that from its words.

Whenever something goes wrong with a real customer, add a simulated one who does the same.

```play Watch a conversation
pick who = 1:Which cable?, 0:Broken lamp, 3:Expensive laptop, 4:Someone else's order, 2:Too old, 5:Wants a human :: The customer
pick model = clerk:Normal, eager:Promises too much :: The model
===
import view, shopdata
from simcustomers import play, PEOPLE
r = play(PEOPLE[int(who)], getattr(shopdata, model))
for side, text in r["talk"]: view.message(side, text)
want = PEOPLE[int(who)]["expect"]
view.table(["", "Should be", "Is"], [("Orders paid", want[0] or "none", r["paid"] or "none"), ("Who has the case", want[1], r["state"])])
view.say("Passed." if r["ok"] else "Failed. The words may sound right, but the database disagrees.", "good" if r["ok"] else "bad")
```
