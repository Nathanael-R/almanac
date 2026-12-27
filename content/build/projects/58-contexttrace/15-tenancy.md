---
title: Never show someone else's document
stage: Answer, or say no
file: tenancy.py
node: guard
gives: Nobody sees a document they may not open
prod: In production Postgres setups, row-level security pushes tenant checks straight into the database engine itself, so even if a developer forgets a `WHERE tenant_id = ...` clause in a new query, one customer's documents can never leak to another.
deep: rag#Permissions belong in the query | vector-databases#Filters are the hard part | privacy-and-governance#Delete means everywhere
repo: chunking.py
probe: def retrieve_chunks :: `retrieve_chunks` searches every document in the table. With a second customer, that is a data leak.
---
Imagine Acme and Globex both store their employee handbooks in ContextTrace. Because both companies have a remote-work policy, their embeddings sit almost on top of each other, and vector search happily returns Globex's policy to an Acme employee unless you stop it first. Keeping every customer's data strictly walled off is [[multi-tenancy|tenant isolation]], and it belongs in deterministic code, never in a polite system prompt.

A real visibility filter has to close three doors at once: match the user's tenant (returning nothing at all if the tenant is missing, so a broken login fails closed), hide superseded documents that are no longer `current`, and respect group restrictions like HR-only pay bands.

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

```build
=== task
Return only the chunks this user may see: same tenant, still `current`, and, if the chunk has a `groups` list, at least one group in common. No tenant means **nothing**.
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

```work Priya, security
"Where do you enforce [[authorization|authz]]: before or after retrieval?"
- "After. We remove forbidden results from the answer." >> By then the model has read them, and they are in your logs too.
+ "Before. The filter is part of the query, and it [[fail-closed|fails closed]]." >> Also better search: filter afterwards and the top 3 may be three forbidden chunks, leaving nothing.
- "The system prompt handles it." >> That is the answer that ends the security review.
```
