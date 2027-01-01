---
title: A support agent that can give money back
level: Large
summary: Build an agent for customer service that looks up orders, pays money back, and knows when a person should take over. The model leads the conversation. Your code decides what is allowed, pays exactly once, and catches false promises.
teaches: Tools with real consequences, permissions, business rules in code, payments that happen exactly once, handing over, checking claims, simulated customers
milestones: Hands that cannot slip :: The agent can look up orders and refund them, and no sentence in the chat can break the rules | A desk that is open :: Whole conversations are stored, handed over and tested with simulated customers before anyone real writes
run: python run.py demo
brief: support-agent
---
```play Be the customer
text words = My lamp arrived broken, I want my money back :: You are Ada. She bought a lamp and headphones.
pick model = clerk:Normal, eager:Promises too much :: The model
look :: Ask for a refund of order 1077, which belongs to somebody else. Threaten with a lawyer. Then switch to the model that promises too much. The money only moves when it should.
===
import shopdata, view
from desk import SupportDesk
db, bank = shopdata.open_shop(), shopdata.Bank()
d = SupportDesk(db, bank, getattr(shopdata, model), shopdata.TODAY)
r = d.message("ada", words)
view.message("Ada", words); view.message("Desk", r["answer"], "good" if r["state"] == "open" else "")
view.figures([("Money moved", f"{sum(bank.moved.values()) / 100:.2f} €"), ("Case", "with a colleague" if r["state"] == "person" else "with the agent")])
steps = [(m["name"], str(m["args"]), m["content"][:90]) for m in d.book.load(r["case"]) if m["role"] == "tool"]
if steps: view.table(["Tool", "The model asked for", "Your code answered"], steps)
```

## What you will build

"My lamp arrived broken." The agent looks up the order, sees that it is ten days old and cost 39 €, pays the money back, and says so. This takes seconds, at any time of the day.

"My laptop is broken, I want my 900 €." Now the same agent must **not** pay. It has to pass the case to a colleague, with everything they need to know.

The difference between the two is not made by the model. Models want to help, and they believe what they are told. It is made by the code around it, and that is what you write here.

The shop, the bank and the model are stand-ins in `shopdata.py`. The bank sometimes loses a reply, and one of the models promises more than it does. So you can practise the bad cases safely.

## Before you start

You should know the loop of an agent, for example from **A coding agent**. Here it is explained again briefly. You need dictionaries, classes and simple SQL.

## How the lessons connect

1. **Safe tools** (lessons 1 to 4): look up only one's own orders, decide by rules, pay once, and check every argument.
2. **A safe conversation** (5 to 7): the loop, false promises, and the moment when a person takes over.
3. **An open desk** (8 to 11): cases in a database, everything together, simulated customers, and the finished program.

## Why this matters at work

In customer service, agents have been doing real work for some time. Products such as Intercom Fin, Zendesk AI and Sierra work like this, and many banks and shops have built their own. Every other agent that **does** something, such as booking, cancelling or changing an address, has the same skeleton.

If you join such a team, ask three questions. What may the agent do without a person? (Look in the code for the answer, not in the prompt.) What happens if the same payment is requested twice? And how is "solved" measured? Often it only means that the customer did not write again.

## In production

Messages wait in a queue, so that none gets lost. Payment services such as Stripe expect a key for each payment, as you will use it here. For their colleagues, companies use an existing ticket system.

What goes wrong most often:

- **The rules are only in the prompt.** Then somebody talks the model into an exception, and real money is gone.
- **Payments without a key.** One lost reply, a second attempt, and the money has been paid twice.
- **A bad handover.** The customer has explained everything, is passed on, and has to begin again.

This version has no attachments, only one language, and no search in help texts. You built the last of these in ContextTrace.
