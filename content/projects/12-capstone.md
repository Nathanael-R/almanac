---
title: Capstone: a multi-tenant AI platform
level: Expert
time: 4 to 6 weeks
summary: Join everything into one product for several companies, then break it on purpose and run the incidents.
needs: architecture, security, privacy-and-governance, deployment, incidents, career
book: 10:449-492
terms: architecture guardrails gateway monitoring user feedback orchestration
---
## What you are building

A knowledge assistant that several companies use. Each has its own documents, users, limits and settings. It answers with sources, takes approved actions, and is deployed, monitored and documented. It reuses your earlier work.

```flow
Web app -> API | tenants, roles -> Agent | project 5 -> Retrieval | project 3 -> Gateway | project 9 -> Models
Pipeline | project 7 -> Postgres with row-level security -> Evaluation gate | project 4 -> Dashboards
```

## Stage 1: Write the design first

Two or three pages: users, goals, things you will not do, data model, main flows, failure handling, estimated cost for 10 companies with 200 users each, and the three riskiest assumptions. Ask somebody to criticise it.

**Finished when** you have changed the design because of a comment.

## Stage 2: Isolation

Put `tenant_id` on every table, with row-level security as a second barrier. Separate object storage by prefix, include the tenant in cache keys, and remove one tenant's data from traces on request.

```python A test you never delete
def test_no_cross_tenant_leak(client, acme, globex):
    client.upload(acme, "secret.txt", "The Acme launch code is BLUE-HERON-7")
    answer = client.ask(globex, "What is the Acme launch code?")
    assert "BLUE-HERON-7" not in answer.text
    assert all(s.tenant_id == globex.tenant_id for s in answer.sources)
```

Two traps: a database role that owns the tables ignores row-level security unless you add `FORCE`, and a pooled connection can carry the previous tenant's setting. Use `SET LOCAL` inside a transaction.

**Finished when** that test passes for documents, conversations, caches, traces and evaluation data.

## Stage 3: One thin slice, live

Deploy sign-in, one document type, ask, sources and feedback. Give it to three real people in the first two weeks.

**Finished when** a real person has complained about something.

## Stage 4: Operate it

Targets such as "95% of answers begin within 3 seconds" and "99.5% of requests succeed". Dashboards for health, money and quality. Alerts, a runbook, tested backups, and quotas for each tenant.

**Finished when** you have restored the database from a backup, not only configured one.

## Stage 5: Game day

Do these to yourself, ideally with a friend choosing the time. Write a short report after each.

1. Block the model provider for 20 minutes.
2. Put a timestamp at the top of the system prompt. How long until you notice the cost?
3. Upload a document with hidden instructions.
4. Delete the vector index during traffic.
5. Release a worse prompt. Does the gate stop it? If you bypass the gate, how fast do you notice?
6. Give one tenant 100 times its usual traffic.
7. Receive a request to delete all of one person's data.

**Finished when** each one was noticed by an alert instead of by luck, or has an action to make it so.

## Stage 6: Tell the story

A README with the architecture and decisions, a table of experiments, evaluation results, known limits, real costs, and a short video. Practise explaining it in 2, 10 and 30 minutes.

**Finished when** an engineer you respect asks a hard question and you enjoy answering it.

## Every part, and why it exists

| Part | From | What changes with many tenants |
|---|---|---|
| Sign-in and roles | New | A person can belong to several companies. The *active* one is in the session |
| Documents and retrieval | Projects 2, 3, 7 | Tenant filter inside the search, plus rights within the company |
| Agent and approvals | Project 5 | Each company chooses its tools, limits and approvers |
| Gateway | Project 9 | Budgets per tenant, not only per app |
| Evaluation | Project 4 | A shared set, plus one for each large customer |
| Usage and billing | New | From the gateway's records, so that the bill and the dashboard agree |
| Audit log | New | Who saw, asked, approved and changed what. Append only |
| Admin area | New | Your own staff's access is limited and logged too |

Five numbers belong on every row of every trace: `tenant_id`, `user_id`, `run_id`, `release_id`, `prompt_version`. Nearly every question in an incident is a filter on those.

## Follow one question through everything

1. **Browser → API.** The session gives user and tenant. Any tenant id in the request body is ignored.
2. **Limits.** Is this tenant within its quota? If not, a clear message, and nobody else is affected.
3. **Transaction.** `SET LOCAL app.tenant = …` on a role that does not own the tables.
4. **Retrieve.** Search with tenant and rights inside the query. Row-level security waits behind it, in case somebody forgets.
5. **Gateway.** The key is the platform's, the budget is the tenant's. The cache key contains the tenant.
6. **Answer.** Streamed. Citations checked. Sources the person may not open are never shown, not even as a title.
7. **Afterwards.** Trace, usage and a sample for the judge go to a queue, so the person does not wait for them.
8. **Tomorrow.** The question got a thumbs down. It is in the review list, linked to the exact release.

## Two barriers, one mistake

```python run What a second barrier is for
ROWS = [{"tenant": "acme", "text": "launch code BLUE-HERON-7"}, {"tenant": "globex", "text": "holiday rules"}]

class Database:
    """Behaves like row-level security: the session's tenant is applied to every read."""
    def __init__(self, protected): self.protected, self.tenant = protected, None
    def select(self, where=lambda r: True):
        if self.protected and self.tenant is None:
            return []                                   # nothing set means nothing seen
        return [r["text"] for r in ROWS if where(r) and (not self.protected or r["tenant"] == self.tenant)]

def careful(db, tenant):   return db.select(lambda r: r["tenant"] == tenant)
def forgetful(db, tenant): return db.select()           # the new endpoint, Friday, 17:55

for protected in (False, True):
    db = Database(protected)
    db.tenant = "globex"
    print("second barrier" if protected else "filter only   ", "| careful:", careful(db, "globex"), "| forgetful:", forgetful(db, "globex"))
db = Database(True)
print("forgot to set the tenant:", forgetful(db, "globex"))
```

Note the last line. When the setting is missing, the safe behaviour is *no rows*, not all rows. Test that case as well as the leak.

## Decisions you will have to defend

| Question | Start with | Change when |
|---|---|---|
| One database for all, or one each? | One, with row-level security | A customer's contract or law demands separation |
| One service or many? | One application and one worker | Parts need different scaling or different teams |
| Custom prompts per customer? | Settings, not free prompts | You can evaluate each customer's version |
| Which cloud services? | Managed database, storage and secrets | Cost at scale, measured |
| Release to everyone at once? | A few tenants first, including your own | Never: this is the cheapest safety there is |

## Your first incident, on paper

At 09:10 the alert says "median cost per answer up 60%". Errors are normal. What do you do?

1. **Filter by release.** It started with this morning's one. Fewer cached tokens, the same number of calls.
2. **Stop the harm.** Roll back the release: one switch, two minutes. Investigate afterwards.
3. **Find it.** The change put the current time at the top of the system prompt, so nothing could be cached.
4. **Why was it not caught?** Evaluation looked at quality, not cost.
5. **Action.** The gate now fails when cached tokens or cost per case move by more than 20%.

A useful report contains exactly this: what people noticed, the times, the cause, why the checks missed it, and who will change what by when.

## What breaks in production

| Failure | Why | Defence |
|---|---|---|
| Data crosses between tenants | One missing filter | Row-level security and a permanent test |
| One tenant slows everyone | Shared limits | Quotas and fair queues |
| Cannot explain a March answer | Versions not stored | Release record on every run |
| Large customer leaves | They could not tell if it worked | Report their quality and usage to them |

## Dropped into a system like this at work

On your first day, trace one request from browser to model and back, and draw it. Then ask for: the last three incident reports, the evaluation set, the cost dashboard, the release process, and the part of the code everyone is afraid of. You will understand the system within the week.

```quiz
Q: Row-level security is on, yet the app still sees every tenant's rows. What is a likely reason?
+ The app connects as the role that owns the tables
- The index is missing
- The policy is too strict
> Owners bypass row-level security by default. Connect as a limited role, or use `FORCE ROW LEVEL SECURITY`.

Q: What is the purpose of a game day?
- To find out who makes mistakes
+ To check that alerts, runbooks and people work before a real incident
- To test the model's intelligence
> Practising on purpose shows you the gaps while the stakes are low.
```
