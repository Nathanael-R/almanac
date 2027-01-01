---
title: A platform for many customers
level: Expert
summary: The last project brings everything together. A hundred companies use the same AI service, and each has its own settings, rights, budget and data. None of them may ever see anything of another. You build the rules, and the service that keeps them.
teaches: Settings per customer, rights, quotas, audit logs, deletion everywhere, releases in rings
milestones: The parts that do the work :: Each rule works alone | The working program :: One service with keys, budgets, export, deletion and an audit log
run: python run.py
brief: capstone
---
```play One request, three customers
select tenant = acme, globex, tiny :: Customer
select action = ask, export, delete :: What they want
===
from tenantconfig import config_for
from access import allowed_to
from auditlog import AuditLog
import view
c = config_for(tenant); ok, why = allowed_to(c, {"tenant": tenant, "role": "member"}, action, tenant)
log = AuditLog(); log.add(tenant, "bo", action, "yes" if ok else "no")
view.table(["Setting", "Value"], [[k, str(v)] for k, v in c.items()])
view.say(f"{action}: " + ("allowed." if ok else f"refused. {why}"), "good" if ok else "bad")
view.say(f"In the log: {log.rows[-1]['who']} tried to {action}: {log.rows[-1]['result']}. Log intact: {log.intact()}.")
```

## What you will build

Your assistant is good. A first company uses it, then a second. Then a large one asks, and sends a list of 200 questions. "Who can see our data? Can you prove it? What happens if we leave? Can we stay on the old version? What if another customer overloads you?"

These are not questions about the model. They decide whether anybody buys your product.

You build a platform that has a good answer to each of them. Several customers, called **tenants**, share one service. Each has its settings, and pays for a plan. Every request passes through the same door. Everything is written down in a diary that nobody can falsify. And if somebody leaves, everything is really gone.

## Before you start

This is the last project, and it assumes that you are confident with classes, dictionaries and a little SQL. You do not need to have done all the others. If an idea has appeared before, it is briefly explained again.

## How the lessons connect

1. **Who gets what?** (lessons 1 to 3): settings, rights and quotas for each customer.
2. **What can you prove?** (lessons 4 and 5): a diary that cannot be falsified, and deletion you can check.
3. **How do you change something?** (lesson 6): new versions, the careful customers last.
4. **The service** (lessons 7 to 9): a database without mix-ups, every request through every rule, and the open door for customers.

## Why this matters at work

Every product for companies reaches this point. Large companies also build such platforms for themselves, with departments instead of customers: the personnel department must not see what the legal department asks.

You can get to know such a platform with two tests. Create a customer, delete it, and search for what is left. And search the code for `if tenant == "acme"`. The more often you find it, the more carefully you should tread.

## In production

PostgreSQL can keep the customers' rows apart itself (row-level security). Each customer has a key of their own, quotas are in Redis, and the diary is in a store where nothing can be changed.

What goes wrong most often:

- **One forgotten filter.** In a search or a cache the customer is missing, and one gets the contract of another as an answer.
- **One loud customer.** Their script uses up the shared limit, and everybody else gets errors.
- **Forgotten copies.** The customer is deleted, but not in the search index, and not in the test questions.
