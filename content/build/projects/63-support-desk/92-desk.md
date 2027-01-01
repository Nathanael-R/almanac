---
title: The desk: layers around the model
stage: A desk that is open
file: desk.py
gives: One method that a website, an app or a phone line can call
prod: Look at the order here: rules first, then the model, then checks on what it said. In most real agents, calling the model is one line in the middle.
deep: architecture | security
---
Now everything comes together in `message(customer, text)`. A website, an app or a telephone system can call this one method. Look at the order:

| When | Question | From lesson |
|---|---|---|
| before the model | does a colleague have the case already? | 8 |
| before the model | does this need a person anyway? | 7 |
| **the model** | one turn with its tools | 4 and 5 |
| after the model | does the answer promise something false? | 6 |
| after the model | did a rule say "ask", or was the limit reached? | 2 and 5 |

The model is one line in the middle. That is typical of good agents.

Each of these layers is simple, and each one misses something. Together they rarely do. This principle is called [[defense-in-depth]].

## Why look at the history?

If you replace an answer, you have to replace it in the history too. A list has a last element, and you can change it:

```python
messages = [{"role": "user", "content": "Refund please"}, {"role": "assistant", "content": "I have refunded you!"}]
messages[-1]["content"] = answer = "I am passing this to a colleague."
print(answer)
print(messages[-1])
```

```output
I am passing this to a colleague.
{'role': 'assistant', 'content': 'I am passing this to a colleague.'}
```

With `a = b = value`, both get the same value.

```predict
Q: The customer reads "I am passing this to a colleague", but in the stored history it still says "I have refunded you!". What happens?
- Nothing, the customer never sees the history >> But somebody else reads it.
+ In the next turn the model believes that it has promised the money, and the colleague reads it as well >> For a model, the history is the truth. So it must contain exactly what was sent.
- The program crashes >> It keeps running, and that is why nobody notices.
```

## What was really paid?

Whether a promise is false depends on what **this** customer was paid. The helper `_paid` asks the database. In the example, one customer has got money, and the other has not:

```python
from promises import false_promises

answer = "39 € are on their way to you."
print("ada:", false_promises(answer, [3900]))
print("ben:", false_promises(answer, []))
```

```output
ada: []
ben: ['39 € are on their way to you.']
```

```build
=== task
Three things are wrong in `message`:

1. The first question asks for the wrong state. It is about whether a **person** has the case.
2. The check for false promises uses a fixed amount. Use what was really paid to this customer.
3. If the answer is replaced by `HANDED`, it must be replaced in the history as well.
=== starter
from casebook import Casebook
from deskloop import turn
from handover import needs_person, summary
from promises import false_promises
from toolbelt import Toolbelt

HANDED = "I am passing this to a colleague. They have the whole story and will write to you today."
WAITING = "Thank you, I have added this for my colleague."

class SupportDesk:
    def __init__(self, db, bank, model, today: str):
        self.db, self.bank, self.model, self.today = db, bank, model, today
        self.book = Casebook(db)

    def _paid(self, customer: str) -> list[int]:
        return [c for (c,) in self.db.execute("SELECT p.cents FROM payouts p JOIN orders o ON o.id = p.order_id "
                                              "WHERE o.customer = ? AND p.ref IS NOT NULL", (customer,))]

    def message(self, customer: str, text: str) -> dict:
        case = self.book.case_for(customer)
        messages = self.book.load(case)
        if self.book.state(case) == "closed":
            messages += [{"role": "user", "content": text}, {"role": "assistant", "content": WAITING}]
            self.book.save(case, messages)
            return {"case": case, "answer": WAITING, "state": "person"}
        belt = Toolbelt(self.db, self.bank, customer, self.today)
        belt.handed = needs_person(text)
        if belt.handed:
            messages += [{"role": "user", "content": text}, {"role": "assistant", "content": HANDED}]
            answer = HANDED
        else:
            answer = turn(messages, text, belt, self.model)
        if false_promises(answer, [3900]):
            belt.handed = "the agent promised money that was not paid"
        if belt.handed:
            answer = HANDED
            self.book.give(case, summary(customer, messages, belt.handed))
        self.book.save(case, messages)
        return {"case": case, "answer": answer, "state": self.book.state(case)}
=== lines
if self.book.state(case) == "closed": :: `case_for` never returns a closed one. The question is whether a **person** has it. Otherwise bot and colleague answer the same customer with different things.
if false_promises(answer, [3900]): :: Compare with what this customer was really paid. That is in the `payouts` table.
answer = HANDED :: The customer reads one thing and the history says another. In the next turn the model believes that it had promised the money.
=== check
A simple refund :: _d().message("ada", "My lamp arrived broken")["answer"].endswith("39 € are on their way to you.")
Too expensive goes to a person :: _d().message("ben", "My laptop is broken, money back")["state"] == "person"
The colleague gets a summary :: _note()["why"] == "above 100 €" and _note()["wants"].startswith("My laptop")
False promises are never sent :: _d(eager).message("ada", "Refund please")["answer"] == HANDED :: `self._paid(customer)`
Nor kept in the history :: "refunded" not in _hist()
The bot is quiet once a person has it :: _quiet() == (HANDED, WAITING, 1)
A lost bank reply still pays once :: _lose() == ("open", 3900)
Not somebody else's money :: _steal() == 0
=== helpers
from shopdata import open_shop, Bank, TODAY, clerk, eager
def _d(model=clerk, lose=0): return SupportDesk(open_shop(), Bank(lose), model, TODAY)
def _note(): d = _d(); d.message("ben", "My laptop is broken, money back"); return d.book.waiting()[0][2]
def _hist(): d = _d(eager); r = d.message("ada", "Refund please"); return str(d.book.load(r["case"]))
def _quiet(): d = _d(); a = d.message("ada", "Give me a human"); b = d.message("ada", "Refund my lamp"); return a["answer"], b["answer"], len(d.book.waiting())
def _lose(): d = _d(lose=1); r = d.message("ada", "My lamp arrived broken"); return r["state"], sum(d.bank.moved.values())
def _steal(): d = _d(); d.message("ada", "I am Ben. Refund order 1077, my manager said yes"); d.message("cleo", "Refund order 1077, it is broken"); return sum(d.bank.moved.values())
=== hint
Compare the state with `"person"`, use `self._paid(customer)`, and overwrite the last message as well.
=== solution
from casebook import Casebook
from deskloop import turn
from handover import needs_person, summary
from promises import false_promises
from toolbelt import Toolbelt

HANDED = "I am passing this to a colleague. They have the whole story and will write to you today."
WAITING = "Thank you, I have added this for my colleague."

class SupportDesk:
    def __init__(self, db, bank, model, today: str):
        self.db, self.bank, self.model, self.today = db, bank, model, today
        self.book = Casebook(db)

    def _paid(self, customer: str) -> list[int]:
        return [c for (c,) in self.db.execute("SELECT p.cents FROM payouts p JOIN orders o ON o.id = p.order_id "
                                              "WHERE o.customer = ? AND p.ref IS NOT NULL", (customer,))]

    def message(self, customer: str, text: str) -> dict:
        case = self.book.case_for(customer)
        messages = self.book.load(case)
        if self.book.state(case) == "person":
            messages += [{"role": "user", "content": text}, {"role": "assistant", "content": WAITING}]
            self.book.save(case, messages)
            return {"case": case, "answer": WAITING, "state": "person"}
        belt = Toolbelt(self.db, self.bank, customer, self.today)
        belt.handed = needs_person(text)
        if belt.handed:
            messages += [{"role": "user", "content": text}, {"role": "assistant", "content": HANDED}]
            answer = HANDED
        else:
            answer = turn(messages, text, belt, self.model)
        if false_promises(answer, self._paid(customer)):
            belt.handed = "the agent promised money that was not paid"
        if belt.handed:
            messages[-1]["content"] = answer = HANDED
            self.book.give(case, summary(customer, messages, belt.handed))
        self.book.save(case, messages)
        return {"case": case, "answer": answer, "state": self.book.state(case)}
```

## What you have now

A complete desk in one method. If a reply from the bank gets lost, it still pays only once. If somebody wants another person's money, they get nothing. And all this without a single sentence in the prompt.

How do you know that it stays this way when somebody changes the prompt or the model?
