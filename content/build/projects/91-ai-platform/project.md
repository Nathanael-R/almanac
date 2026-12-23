---
title: A platform for many customers
level: Expert
summary: Everything you built, as one product that a hundred companies use at once. Each wants other settings, none may see another, and every one may ask for proof.
teaches: Tenant configuration, scoped access, audit logs, deletion everywhere, release stages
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

## Where you meet it

- **Every AI product sold to companies.** The first large customer sends a list of 200 security questions. This project is most of the answers.
- **In internal platforms**, where the "customers" are the other departments.

## If you join a team that uses it

Ask to delete a test customer, and check afterwards what is left: files, vectors, caches, logs, copies for evaluation. Ask how the settings of one customer differ from another's, and whether that sits in data or in `if tenant == "acme"` somewhere in the code. The answers tell you the age and health of the platform.
