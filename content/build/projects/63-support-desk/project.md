---
title: A support agent that can give money back
level: Large
summary: Build a customer support agent that looks up orders, issues eligible refunds, and escalates tricky cases to a human. The model handles the conversation, while your code enforces business rules, guarantees exactly-once payouts, and catches false promises.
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

## Where you see this in real products

Customer support is where autonomous AI agents moved from hype into everyday production, precisely because the risks are concrete and measurable:

- **Production support desks.** Platforms like Intercom Fin, Zendesk AI, Sierra, and Decagon (alongside custom bots built inside banks, airlines, and e-commerce shops) use this architecture to resolve routine requests end to end while handing sensitive disputes cleanly to human specialists.
- **Any action-taking agent.** Booking flights, canceling subscriptions, updating shipping addresses, or paying invoices all share this exact skeleton: deterministic authorization and policy checks in code, idempotent write calls, and verification that the model's reply matches what actually happened in the database.

## What to look for on an engineering team

In your first week on a support-agent team, ask three grounding questions. First, **what actions can the agent take without human approval?** Verify that answer in the backend tool code, never by trusting instructions in a system prompt. Second, **what happens if a network hiccup causes the same refund tool call to run twice?** Without idempotency keys, retries become double payouts. Third, **how is "resolved" measured?** A high deflection rate looks impressive on a slide deck until you realize half of those customers simply gave up in frustration.

## Production stack, trade-offs, and what blows up

The pure-Python desk you build here runs turns synchronously on a local ledger; production teams wrap support agents in durable queues like **Temporal** or **SQS/Kafka**, backed by **Stripe/Adyen** idempotency keys, **Zendesk/Intercom** ticket state machines, and human approval queues (**Slack**, **Retool**). Managed platforms (**Intercom Fin**, **Sierra**, **Decagon**) launch in weeks with analytics included, while custom stacks give you exact control over refund policies, ERP integrations, and unit economics.

- **Enforcing rules in prompts instead of code:** Customers social-engineer the model into waiving return windows; if the backend tool trusts the LLM, real money walks out the door.
- **Missing idempotency keys on payment tools:** One network timeout triggers a retry, silently issuing double refunds that finance only catches weeks later during reconciliation.
- **Broken escalation handoffs:** Dropping conversation context or looping a frustrated caller back to the bot after they ask for a human triggers chargebacks and regulatory complaints.

## What this version leaves out

Multilingual support, email attachments, an agent inbox UI, and help-center RAG (which you build in ContextTrace), each fits naturally into `desk.py` or as an additional tool in `toolbelt.py`.
