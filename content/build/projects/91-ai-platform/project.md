---
title: A platform for many customers
level: Expert
summary: Bring everything together into a multi-tenant AI platform serving a hundred companies at once, where every customer gets custom configuration, strict data isolation, tamper-evident audit logs, verified deletion, and safe staged rollouts.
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

## Where you see this in real products

Shipping an AI feature for one friendly beta user is exciting; turning it into a B2B platform that enterprise security teams trust is a whole separate discipline:

- **Every enterprise AI SaaS product.** The day your sales team lands its first large corporate customer, a 200-question security and compliance questionnaire lands in engineering's inbox, asking about tenant isolation, role-based access, audit trails, data retention, and right-to-erasure guarantees. This project builds the concrete mechanics behind almost all of those answers.
- **Internal AI platforms.** Inside large organizations, a central platform team serves dozens of internal business units with the same requirements: separate budgets, separate model policies, strict data boundaries between HR, legal, and engineering, and staged feature rollouts.

## What to look for on an engineering team

Two hands-on tests tell you more about a multi-tenant platform's health than any architecture diagram. First, **try offboarding and deleting a test customer**, then inspect what was left behind across object storage, vector indexes, semantic caches, application logs, and evaluation datasets. Lingering copies are one of the most common compliance failures. Second, check how customer-specific rules are stored: clean platforms keep per-tenant policies in structured configuration tables, whereas aging, fragile codebases hide `if tenant == "acme":` branches scattered across twenty files.

## Production stack, trade-offs, and what blows up

The pure-Python tenant wrapper you build here enforces scoped dictionaries and an append-only log in one process; production platforms enforce isolation with **PostgreSQL Row-Level Security (RLS)**, per-tenant keys (**AWS KMS**/**Vault**), isolated vector namespaces (**Qdrant**, **Turbopuffer**, **`pgvector`**), **Redis** rate/budget limiters, and immutable audit sinks (**S3 Object Lock**). Shared-pool tenancy keeps costs low and deploys simple, whereas dedicated silos (separate DBs or VPCs) satisfy regulated banks and healthcare buyers at a steep operational multiplier.

- **Missing tenant filter in a vector index or semantic cache:** One forgotten `WHERE tenant_id = $1` (or a cache keyed only by prompt text) serves Customer A's contract inside Customer B's answer.
- **Noisy-neighbor spend and rate exhaustion:** Without per-tenant token buckets and hard budget caps, one customer's runaway script burns your shared provider quota and takes down every other tenant.
- **Orphaned copies during offboarding:** Deleting primary rows while leaving tenant embeddings, fine-tuned adapters, or eval exports behind turns routine churn into a failed compliance audit.
