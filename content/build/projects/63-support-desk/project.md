---
title: A support agent that can give money back
level: Large
summary: An agent that looks up orders, refunds the easy cases and hands the rest to a colleague. The model does the talking. Your code decides about the money, pays exactly once, and catches the agent when it promises something that never happened.
teaches: Tools with real consequences, authorization, business rules in code, exactly-once payments, handover, checking claims, simulated customers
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

## Where you meet it

- **The most common AI agent in companies**: Intercom Fin, Zendesk, Sierra, Decagon, or home-made ones inside a shop or bank.
- **In every agent with consequences.** Booking, cancelling, changing an address and paying a bill have the same skeleton.

## If you join a team that uses it

Ask three things in the first week. **What can it do without a person?** Read that in the code, not in the prompt. **What happens when a tool call is repeated?** And **how do they know it works**: "resolved" may only mean that the customer gave up.

## What this one leaves out

Several languages, e-mail with attachments, a screen for colleagues, and help pages as a source, which is ContextTrace. The place for each is `desk.py` or a new tool in `toolbelt.py`.
