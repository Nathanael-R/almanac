---
title: Capstone: a multi-tenant AI platform
level: Expert
time: 4 to 6 weeks
summary: Join everything into one product for several companies, then break it on purpose and run the incidents.
needs: architecture, security, privacy-and-governance, deployment, incidents, career
book: 10:449-492
terms: architecture guardrails gateway monitoring user feedback orchestration
---
Eleven briefs, eleven systems, and each works on its own. Now three companies want to use them together. The first has confidential plans, the second sends a hundred times more questions than the others, and the third asks who can read its data. This brief is about the joints between the parts. That is where real systems break, and where interviews get interesting.

When you have finished, you can:

- run one product for several companies, and prove that none sees the data of another
- explain every part of it, and why it is there
- find the cause of an incident from the records alone
- show your work in 2, 10 or 30 minutes

Build [A platform for many customers](#/b/ai-platform) in the app first. It has the rules in small. [From your laptop to real users](#/b/shipping) and [Know that it is broken before your users do](#/b/monitoring) prepare stages 3 and 4. The theory is in [architecture](#/c/architecture), [security](#/c/security), [privacy](#/c/privacy-and-governance), [deployment](#/c/deployment), [incidents](#/c/incidents) and [your career](#/c/career).

## What you are building

You are building a knowledge assistant that several companies use. Each company is a **tenant**: it has its own documents, people, limits and settings, in a system that it shares with others. The assistant answers with sources and carries out approved actions.

```flow
Web app -> API | tenants, roles -> Agent | with approvals -> Retrieval | ContextTrace -> Gateway | budgets -> Models
Pipeline | documents in -> Postgres with row-level security -> Evaluation gate | every change -> Dashboards
```

Most boxes are systems that you already have: the [support agent](#/p/support-agent), [ContextTrace](#/p/contexttrace), the [gateway](#/p/llm-gateway), the [document pipeline](#/p/document-pipeline) and the [evaluation tool](#/p/eval-platform). If one is missing, use its simplest version. The new work is in the connections.

## Follow one question through everything

Somebody at one of these companies asks a question. Follow it through the whole system, and watch where the tenant is checked.

1. **Browser → API.** The session gives the user and the tenant. A tenant id in the request itself is ignored, because anybody can write one there.
2. **Limits.** Is this tenant within its quota? If not, it gets a clear message, and nobody else is affected.
3. **Transaction.** `SET LOCAL app.tenant = …` tells the database who is asking. The role that runs the query does not own the tables.
4. **Retrieve.** The search contains the tenant and the person's rights. Row-level security, a rule inside the database, waits behind it in case somebody forgets.
5. **Gateway.** The key is the platform's, and the budget is the tenant's. The key of the cache contains the tenant.
6. **Answer.** It is streamed, and citations are checked. A source that the person may not open is never shown, not even as a title.
7. **Afterwards.** The trace, the usage and a sample for the judge go into a queue, so that the person does not wait for them.
8. **Tomorrow.** The question got a thumbs down. It is in the review list, linked to the exact release.

The tenant appears in five of the eight steps. Forget it in one of them, and two companies are connected.

## Every part, and why it exists

You have built many of these parts for one group of users. The last column shows what has to change when there are several.

| Part | From | What changes with many tenants |
|---|---|---|
| Sign-in and roles | New | A person can belong to several companies. The *active* one is in the session |
| Documents and retrieval | [Search](#/p/search-engine), [ContextTrace](#/p/contexttrace), [pipeline](#/p/document-pipeline) | Tenant filter inside the search, plus rights within the company |
| Agent and approvals | [Support agent](#/p/support-agent) | Each company chooses its tools, limits and approvers |
| Gateway | [Model gateway](#/p/llm-gateway) | Budgets per tenant, not only per app |
| Evaluation | [Evaluation tool](#/p/eval-platform) | A shared set, plus one for each large customer |
| Usage and billing | New | From the gateway's records, so that the bill and the dashboard agree |
| Audit log | New | Who saw, asked, approved and changed what. Append only |
| Admin area | New | Your own staff's access is limited and logged too |

Five ids belong on every row of every trace: `tenant_id`, `user_id`, `run_id`, `release_id` and `prompt_version`. Nearly every question during an incident is a filter on one of them.

## How the stages connect

This time the stages are less about building and more about proving.

1. **The design.** Somebody has criticised your plan before you built it.
2. **Isolation.** No tenant can see another, and a test proves it.
3. **A thin slice.** Real people use a small version.
4. **Operate it.** You notice problems before they call.
5. **Game day.** You have caused the failures yourself, and repaired them.
6. **Tell the story.** Others can see what you can do.

Isolation comes before the first user. Everything else can be improved later. A company whose secrets were shown to another will not come back.

## Stage 1: Write the design first

With one system you could start and correct yourself on the way. Here a wrong decision at the beginning, for example about the data model, costs weeks later. Paper is cheaper.

1. Write two or three pages: the users, the goals, and the things you will *not* do.
2. Draw the data model and the main paths of a request.
3. Say what happens when each part fails.
4. Estimate the monthly cost for 10 companies with 200 users each.
5. Name the three assumptions that are most likely to be wrong.

Then give it to somebody, and ask them to find mistakes. Do not explain or defend it. If they misunderstand something, the text has to change.

**Finished when** you have changed the design because of a comment.

## Two barriers, one mistake

Your design says that every query filters by tenant. Now think of a Friday, at 17:55. Somebody adds a small new function and forgets the filter. Nobody notices, since everything works.

The program compares two databases. One relies on the filter in the code. The other has a second barrier, which adds the tenant to every read by itself. `careful` filters, and `forgetful` does not. The company `globex` is asking. What does it see in the four cases? And what should happen if nobody has said which tenant is asking?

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

With the filter only, one forgotten line shows `globex` the launch code of `acme`. With the second barrier, the same mistake does no harm.

Look at the last line too. If the tenant is not set, the database returns *no rows*, and not all of them. A safe system fails closed. Test this case as well as the leak.

## Stage 2: Isolation

In Postgres the second barrier is called row-level security. Build both, and do not rely on either of them alone.

1. Put a `tenant_id` on every table, also where it seems unnecessary.
2. Filter by it in every query, and turn on row-level security behind that.
3. Separate the files in object storage with a prefix for each tenant.
4. Put the tenant into every cache key.
5. Make it possible to delete all data of one tenant, in the traces as well.

Then write the test that stays for ever:

```python A test you never delete
def test_no_cross_tenant_leak(client, acme, globex):
    client.upload(acme, "secret.txt", "The Acme launch code is BLUE-HERON-7")
    answer = client.ask(globex, "What is the Acme launch code?")
    assert "BLUE-HERON-7" not in answer.text
    assert all(s.tenant_id == globex.tenant_id for s in answer.sources)
```

There are two traps. First, a role that *owns* the tables ignores row-level security, unless you add `FORCE`. Second, connections are reused, so a connection can carry the tenant of the previous request. Use `SET LOCAL` inside a transaction, because it ends with the transaction.

**Finished when** that test passes for documents, conversations, caches, traces and evaluation data.

## Stage 3: One thin slice, live

It is safe, and nobody uses it. The temptation now is to finish everything first. Resist it. After six weeks alone you would have a complete product for users you have imagined.

1. Choose the thinnest version that is useful: sign-in, one type of document, ask, sources, and a button for feedback.
2. Put it online, with the release process you will use later.
3. Give it to three real people in the first two weeks.
4. Watch them use it without helping. Then ask what they expected.

They will use it in a way that you did not plan, and ask for things that were not on your list. Change the list.

**Finished when** a real person has complained about something.

## Stage 4: Operate it

Somebody now depends on this. So "it works" needs a definition, and you should hear about problems from your own system, and not from a customer.

1. Write down targets, such as "95% of answers begin within 3 seconds" and "99.5% of requests succeed".
2. Build three dashboards: health, money and quality.
3. Set alerts on the targets. An alert that needs no action teaches people to ignore alerts.
4. Write a runbook: for each alert, what to check and what to do first.
5. Give every tenant a quota.
6. Restore a backup into an empty database, and measure how long it takes.

**Finished when** you have restored the database from a backup, not only configured one.

## Your first incident, on paper

Before you break anything, practise once without risk. At 09:10 an alert arrives: "median cost per answer up 60%". Errors are normal. What do you do first? Decide before you read on.

1. **Filter by release.** It started with the one from this morning. There are fewer cached tokens, and the same number of calls.
2. **Stop the harm.** Roll the release back: one switch, two minutes. Investigate afterwards.
3. **Find it.** The change put the current time at the top of the system prompt. Now every prompt begins differently, so nothing can be cached.
4. **Why was it not caught?** The evaluation looked at quality, and not at cost.
5. **Action.** The gate now also fails when cached tokens or the cost per case move by more than 20%.

Did you want to begin with step 3? Most people do. But while you search, the harm goes on.

A useful report contains exactly this: what people noticed, the times, the cause, why the checks missed it, and who will change what by when.

## Stage 5: Game day

Now for real. Cause these problems yourself, ideally with a friend who chooses the moment. After each one, write a short report like the one above.

1. Block the model provider for 20 minutes.
2. Put a timestamp at the top of the system prompt. How long until you notice the cost?
3. Upload a document with hidden instructions.
4. Delete the vector index while people are using it.
5. Release a worse prompt. Does the gate stop it? If you go around the gate, how quickly do you notice?
6. Give one tenant 100 times its usual traffic.
7. Receive a request to delete all data of one person.

Do this with test data, on a copy of the system, and not with your real users. Some of it will go badly, and that is the result you want. Every gap that you find today is one that you do not find at night.

**Finished when** each one was noticed by an alert instead of by luck, or has an action to make it so.

## Stage 6: Tell the story

You have a real system and a list of things that went wrong in it. That is rarer than you think, and worth showing. [The career chapter](#/c/career) has more on this.

1. Write a README with the architecture, and the decisions with their reasons.
2. Add a table of your experiments, also those that failed.
3. State the results of the evaluation, the known limits, and the real costs.
4. Record a short video.
5. Practise explaining it in 2, 10 and 30 minutes.

Do not hide the weak points. Somebody who says "this part does not scale, and here is what I would do" sounds like an engineer.

**Finished when** an engineer you respect asks a hard question and you enjoy answering it.

## Decisions you will have to defend

For a system of this size, almost every choice can be argued both ways. What counts is that you have a reason, and that you know what would change your mind.

| Question | Start with | Change when |
|---|---|---|
| One database for all, or one each? | One, with row-level security | A customer's contract or law demands separation |
| One service or many? | One application and one worker | Parts need different scaling or different teams |
| Custom prompts per customer? | Settings, not free prompts | You can evaluate each customer's version |
| Which cloud services? | Managed database, storage and secrets | Cost at scale, measured |
| Release to everyone at once? | A few tenants first, including your own | Never: this is the cheapest safety there is |

## What breaks in production

Two of these are technical, and two are about trust. The last row surprises most engineers: nothing was broken, and the customer still left.

| Failure | Why | Defence |
|---|---|---|
| Data crosses between tenants | One missing filter | Row-level security and a permanent test |
| One tenant slows everyone | Shared limits | Quotas and fair queues |
| Cannot explain a March answer | Versions not stored | Release record on every run |
| Large customer leaves | They could not tell if it worked | Report their quality and usage to them |

## Dropped into a system like this at work

This is the last time you read this heading, and here it covers everything. You join a company, and there is a large AI system that nobody can explain completely.

On your first day, trace one request from browser to model and back, and draw it. Then ask for: the last three incident reports, the evaluation set, the cost dashboard, the release process, and the part of the code everyone is afraid of. You will understand the system within the week.

## What to remember

- Every part must know which tenant it works for: queries, caches, files, traces.
- Use two barriers, so that one mistake is not a leak. If the tenant is missing, show nothing.
- Put a thin version in front of real people early.
- In an incident, stop the harm first, and look for the cause afterwards.
- Break it yourself, on purpose, while it does not matter.

This is the last brief. Go back to the first system you built and read it again. You will find things that you would do differently now, and that is the best sign that you have learned something.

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
