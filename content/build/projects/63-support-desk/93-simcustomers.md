---
title: Test it with customers who do not exist
stage: A desk that is open
file: simcustomers.py
gives: A test that plays whole conversations and then looks into the database
prod: Public benchmarks such as tau-bench test agents this way too. Check what actually changed, like whether the refund was made, and don't give points for a friendly message.
deep: evaluation | agent-loop#Reliability is multiplication
---
One question and one answer is not a test for an agent. A conversation branches: it asks back, the customer answers, or gets angry.

So let a [[simulated-user]] write. In production a second model plays the customer from a short description. Ours follows a small script: *if the agent asks "which order", say 1080*.

And how do we grade? Not by reading. We compare the **database** afterwards with what should have happened: which orders were paid, and who has the case.

```predict
Q: An agent passes 90% of the cases on the first try. You run every case 4 times. In how many cases will it be right all 4 times, if its mistakes are random?
- About 90% >> Each run is a new chance to fail.
+ About 66% >> 0.9 × 0.9 × 0.9 × 0.9. Customers come back every day, so being right every time is what counts. This number is called pass^k.
- About 40% >> That would be 9 runs.
```

```build
=== task
`play(person, model)` opens a fresh shop, plays up to 4 messages and returns `{"paid", "state", "ok", "talk"}`. `paid` is the sorted list of orders that were paid. `ok` compares both with `person["expect"]`. `evaluate(people, model)` returns `{"passed", "of", "failed"}` with the names of the failed.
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
