---
title: Permissions: who may see which document?
stage: Answer, or say no
file: tenancy.py
node: guard
gives: Nobody sees a document they may not open
prod: Sooner or later someone will forget `WHERE tenant_id = ...` in a query. Postgres has row-level security for that. The database checks the tenant itself, so the forgotten line doesn't show one customer another customer's documents.
deep: rag#Permissions belong in the query | vector-databases#Filters are the hard part | privacy-and-governance#Delete means everywhere
repo: chunking.py
probe: def retrieve_chunks :: `retrieve_chunks` searches every document in the table. With a second customer, that is a data leak.
---
Two companies use your system: Acme and Globex. Both have a rule about working from home. For the vector search, these two texts are almost identical. An employee of Acme asks, and gets the rule of Globex. In lesson 8 you saw exactly that.

Several customers in one system are called tenants, and keeping them apart is called [[multi-tenancy]]. A mistake here is not a small bug. It is a data leak, and you have to report it.

## Where does the check belong?

There are three places, and only one is right:

- **In the prompt**: "Use only documents of Acme." That is a request. The foreign text is already in the prompt, and a clever question gets it out.
- **After the search**: throw away what is forbidden. Then the best three results may all be forbidden, and nothing is left.
- **Before the search**: forbidden documents are not candidates at all. This is the right one.

## When in doubt, nothing

What if the information about the customer is missing, because of a mistake in the login? Look closely at these two versions:

```python
chunks = [{"owner": "acme"}, {"owner": "globex"}]
user = {}

open_door = [c["owner"] for c in chunks if not (user.get("tenant") and c["owner"] != user["tenant"])]
closed_door = [c["owner"] for c in chunks if user.get("tenant") and c["owner"] == user["tenant"]]
print("skip what is foreign:", open_door)
print("keep what is mine:   ", closed_door)
```

```output
skip what is foreign: ['acme', 'globex']
keep what is mine:    []
```

With complete data both do the same. With a missing tenant, the first one shows **everything**. The second closes when in doubt. This is called [[fail-closed]].

## Two more conditions

**Outdated documents.** The handbook of 2024 still says 20 days. It is not secret, but wrong. Such documents are marked with `current: False`.

**Groups.** Some documents are only for certain people, such as salary tables for the personnel department. The person needs at least one of the groups named there. With sets, `&` gives what both have in common:

```python
print({"hr", "it"} & {"hr"}, bool({"it"} & {"hr"}))
```

```output
{'hr'} False
```

```predict
Q: A developer forgets the condition `WHERE tenant = ...` in a single new query. How can you make sure that this does not become a leak?
- By being more careful in reviews >> That helps, until somebody is tired.
+ With a second lock in the database itself, which adds the condition automatically >> PostgreSQL can do this. It is called row-level security. Good protection does not depend on one line.
- With a sentence in the system prompt >> A prompt is not a lock.
```

```build
=== task
`visible(chunks, user)` returns only what this person may see:

1. No tenant: an empty list.
2. Only chunks whose `owner` is the tenant.
3. Only those that are `current`. If the field is missing, they count as current.
4. If a chunk has a list `groups`, the user must be in at least one of them.
=== starter
def visible(chunks: list[dict], user: dict) -> list[dict]:
    out = []
    for c in chunks:
        if user.get("tenant") and c["owner"] != user["tenant"]:
            continue
        out.append(c)
    return out
=== lines
def visible :: One function that every search passes through. In Postgres you can go further with **row-level security**: the database adds the condition itself, so a forgotten `WHERE` cannot leak.
if user.get("tenant") and :: Read this slowly. If the tenant is *missing*, the condition is false and nothing is skipped: a broken login sees everything. When in doubt, a guard must close. That is **fail closed**.
out.append(c) :: Also needed here: the 2024 handbook still says 20 days. It is not secret, just wrong now. Old documents are one of the commonest reasons for confident wrong answers.
=== check
Only your own tenant :: {c["owner"] for c in visible(_cs(), {"tenant": "acme"})} == {"acme"}
No tenant sees nothing :: visible(_cs(), {}) == [] and visible(_cs(), {"tenant": ""}) == [] :: Compare directly: `c["owner"] == user.get("tenant")`, after making sure there is one.
Outdated documents are left out :: "old" not in [c["id"] for c in visible(_cs(), {"tenant": "acme"})] :: `c.get("current", True)`
Groups are respected :: [c["id"] for c in visible(_cs(), {"tenant": "acme", "groups": ["hr"]})] == ["a", "pay"] and [c["id"] for c in visible(_cs(), {"tenant": "acme"})] == ["a"] :: `set(c["groups"]) & set(user.get("groups", []))`
=== helpers
def _cs():
    return [{"id": "a", "owner": "acme", "current": True}, {"id": "old", "owner": "acme", "current": False}, {"id": "pay", "owner": "acme", "current": True, "groups": ["hr"]}, {"id": "g", "owner": "globex", "current": True}]
=== hint
Return early with `[]` when there is no tenant. Then one list with three conditions joined by `and`.
=== solution
def visible(chunks: list[dict], user: dict) -> list[dict]:
    tenant, groups = user.get("tenant"), set(user.get("groups", []))
    if not tenant:
        return []
    return [
        c for c in chunks
        if c["owner"] == tenant
        and c.get("current", True)
        and ("groups" not in c or groups & set(c["groups"]))
    ]
```

## What you have now

One door through which every search has to pass. In the experiment, sign in as Acme and try the three kinds of protection.

The right chunks are chosen, and the person may see them. Now they are given to the model.

```play Look over Globex's shoulder
select who = acme, globex :: Signed in as
select guard = none, ask the model nicely, filter before search :: Protection
===
from vector_search import search
from tenancy import visible
from toolkit import chunks_of, embed
import view
q = "Can employees work remotely?"
cs = chunks_of()
pool = visible(cs, {"tenant": who}) if guard == "filter before search" else cs
rows = search(embed(q), pool, 3)
leak = [r for r in rows if r["owner"] != who]
view.chunks([{"text": r["content"].replace("\n", ": "), "tag": r["owner"], "tone": "bad" if r["owner"] != who else ""} for r in rows], "What reaches the model")
view.say({"none": "Another company's policy is in the prompt.", "ask the model nicely": "“Only use documents of this customer” is a request. The text is still in the prompt, and one clever question gets it out.", "filter before search": "The other documents were never candidates."}[guard] if leak or guard == "filter before search" else "No leak this time. Luck is not a control.", "bad" if leak else "good")
```

```work Priya, security
"Where do you enforce [[authorization|authz]]: before or after retrieval?"
- "After. We remove forbidden results from the answer." >> By then the model has read them, and they are in your logs too.
+ "Before. The filter is part of the query, and it [[fail-closed|fails closed]]." >> Also better search: filter afterwards and the top 3 may be three forbidden chunks, leaving nothing.
- "The system prompt handles it." >> That is the answer that ends the security review.
```
