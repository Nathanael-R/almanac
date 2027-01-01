---
title: Every request through every rule
stage: The working program
file: platformcore.py
gives: The whole product in one class: settings, rights, budget, version, answer, proof
prod: Read `ask` from top to bottom. A big customer's security team will ask you about nearly every line, and you can show them the code.
deep: architecture | security | privacy-and-governance
---
Each question that comes in takes the same route. Read it from top to bottom:

| Step | Your part | If not |
|---|---|---|
| Does this customer exist? | | 404 |
| May they do this? | `allowed_to` (lesson 2) | 404 or 403 |
| Is there any budget left? | `spent` (7) and `config_for` (1) | 402 |
| Which version? | `version_for` (6) | |
| Ask the model | | 502 |
| Store it | `Door` (7) | |
| **Always**: write in the diary | `AuditLog` (4) | |

The order is important. The model costs money, so it comes last. If somebody has no right, nothing should have been spent on them.

```python
from datastore import Store
from platformcore import Platform
from tenantconfig import TENANTS

customers = {name: {"ring": 2} for name in TENANTS}
p = Platform(Store(), customers, {"new": "v2", "old": "v1", "ring": 2}, lambda model, version, q: (f"{model} says hi", 1.0), lambda: "2026-03-14")
ada = {"name": "ada", "tenant": "acme", "role": "member"}
print(p.ask(ada, "acme", "hi"))
print(p.ask(ada, "globex", "hi"))
print(p.erase(ada, "acme"))
print([(r["who"], r["action"], r["result"]) for r in p.audit.rows])
```

```output
(200, {'answer': 'large says hi', 'version': 'v2', 'region': 'eu'})
(404, {'error': 'Not found.'})
(403, {'error': 'Your role may not do this.'})
[('ada', 'ask', '200'), ('ada', 'ask', '404'), ('ada', 'delete', '403')]
```

## The refused ones are the interesting ones

Look at the last line. The refused attempts are in the diary too. If somebody tries out the names of other companies, you can see it only there.

Therefore the writing happens in `finally`, which runs in every case, after success, after a refusal and after a crash:

```python
def request(kind):
    status = 500
    try:
        if kind == "crash":
            raise RuntimeError("oops")
        status = 200
        return status
    finally:
        print(kind, "-> diary:", status)

request("fine")
try:
    request("crash")
except RuntimeError:
    pass
```

```output
fine -> diary: 200
crash -> diary: 500
```

`status` begins at 500. If something breaks before anybody has set it, the diary is right all the same.

```predict
Q: Should the text of the question be in the diary too?
- Yes, as complete as possible >> Then private data is in a log that nobody can change or delete.
+ No, only who, what, when and the result >> Remember the lesson on deletion. If somebody asks for everything to be erased, there must be nothing in a place that cannot be changed.
- Only if there was an error >> It is just as private then.
```

```build
=== task
Three rules are not connected:

1. The diary stays empty. In `finally`, add a row with the owner, the name of the person, the action, and the status as text.
2. The budget is not checked. In `ask`, compare `door.spent(...)` for the current month with `config["monthly_budget"]`. `self.today()` returns a day such as `2026-03-14`.
3. For "Not found.", the status must be 404, and not 403.
=== starter
from access import allowed_to
from auditlog import AuditLog
from erasure import erase_tenant
from stages import version_for
from tenantconfig import config_for

class Platform:
    def __init__(self, store, customers: dict, release: dict, model, today):
        self.store, self.customers, self.release, self.model, self.today = store, customers, release, model, today
        self.audit = AuditLog()

    def _guarded(self, user: dict, owner: str, action: str, work) -> tuple[int, dict]:
        status = 500
        try:
            if owner not in self.customers:
                status, body = 404, {"error": "Not found."}
                return status, body
            config = config_for(owner)
            ok, why = allowed_to(config, user, action, owner)
            if not ok:
                status, body = 403, {"error": why}
                return status, body
            status, body = work(config)
            return status, body
        finally:
            pass

    def ask(self, user: dict, owner: str, question: str) -> tuple[int, dict]:
        def work(config):
            door = self.store.for_tenant(owner)
            if False:
                return 402, {"error": "This month's budget is used up."}
            version = version_for(self.customers[owner], self.release)
            try:
                text, cost = self.model(config["model"], version, question)
            except Exception:
                return 502, {"error": "The model did not answer. Please try again."}
            door.save(user["name"], question, text, cost, self.today())
            return 200, {"answer": text, "version": version, "region": config["region"]}
        return self._guarded(user, owner, "ask", work)

    def export(self, user: dict, owner: str) -> tuple[int, dict]:
        return self._guarded(user, owner, "export", lambda config: (200, {"answers": self.store.for_tenant(owner).answers()}))

    def erase(self, user: dict, owner: str) -> tuple[int, dict]:
        def work(config):
            result = erase_tenant(owner, {"answers": self.store})
            return (200 if result["done"] else 500), result
        return self._guarded(user, owner, "delete", work)
=== lines
finally: :: No trace. When a customer asks "who read our data in March?", there is nothing to show.
if False: :: The budget is written in the contract and checked by nobody.
403 :: Tells a stranger that this customer exists.
=== check
A normal question :: _p().ask(ADA, "acme", "hi")[0] == 200
Another company does not exist for you :: _p().ask(GUS, "acme", "hi")[0] == 404
Your role may not do this :: _p().export({**ADA, "role": "viewer"}, "acme")[0] == 403
The budget holds :: _budget() == [200, 200, 402]
A pinned customer keeps the old version :: _p().ask(ADA, "acme", "hi")[1]["version"] == "v1" and _p().ask(GUS, "globex", "hi")[1]["version"] == "v2"
A failing model is a clean 502 :: _broken() == (502, False)
Every try is in the log, refused ones too :: _trail() == (["200", "404", "403"], True, False)
Erased means erased :: _gone() == (200, 0)
=== helpers
from datastore import Store
ADA, GUS = {"name": "ada", "tenant": "acme", "role": "admin"}, {"name": "gus", "tenant": "globex", "role": "member"}
RELEASE = {"new": "v2", "old": "v1", "ring": 1}
CUSTOMERS = {"acme": {"ring": 0, "pinned": "v1"}, "globex": {"ring": 1}, "tiny": {"ring": 2}}
def _m(name, version, q): return f"{name} {version}: {q}", 5.0
def _p(m=_m): return Platform(Store(), CUSTOMERS, RELEASE, m, lambda: "2026-03-14")
def _budget(): p = _p(); t = {"name": "t", "tenant": "tiny", "role": "member"}; return [p.ask(t, "tiny", "hi")[0] for _ in range(3)]
def _broken():
    def m(*a): raise RuntimeError("secret path /srv")
    s, b = _p(m).ask(ADA, "acme", "hi"); return s, "/srv" in str(b)
def _trail(): p = _p(); p.ask(ADA, "acme", "my salary"); p.ask(GUS, "acme", "x"); p.export({**ADA, "role": "viewer"}, "acme"); return [r["result"] for r in p.audit.rows], p.audit.intact(), "salary" in str(p.audit.rows)
def _gone(): p = _p(); p.ask(ADA, "acme", "x"); s, _ = p.erase(ADA, "acme"); return s, p.store.count("acme")
=== hint
One private method `_guarded(user, owner, action, work)` checks the right, runs `work(config)`, and writes the audit line in `finally`. All three actions use it.
=== solution
from access import allowed_to
from auditlog import AuditLog
from erasure import erase_tenant
from stages import version_for
from tenantconfig import config_for

class Platform:
    def __init__(self, store, customers: dict, release: dict, model, today):
        self.store, self.customers, self.release, self.model, self.today = store, customers, release, model, today
        self.audit = AuditLog()

    def _guarded(self, user: dict, owner: str, action: str, work) -> tuple[int, dict]:
        status = 500
        try:
            if owner not in self.customers:
                status, body = 404, {"error": "Not found."}
                return status, body
            config = config_for(owner)
            ok, why = allowed_to(config, user, action, owner)
            if not ok:
                status, body = 404 if why == "Not found." else 403, {"error": why}
                return status, body
            status, body = work(config)
            return status, body
        finally:
            self.audit.add(owner, user["name"], action, str(status))

    def ask(self, user: dict, owner: str, question: str) -> tuple[int, dict]:
        def work(config):
            door = self.store.for_tenant(owner)
            if door.spent(self.today()[:7]) >= config["monthly_budget"]:
                return 402, {"error": "This month's budget is used up."}
            version = version_for(self.customers[owner], self.release)
            try:
                text, cost = self.model(config["model"], version, question)
            except Exception:
                return 502, {"error": "The model did not answer. Please try again."}
            door.save(user["name"], question, text, cost, self.today())
            return 200, {"answer": text, "version": version, "region": config["region"]}
        return self._guarded(user, owner, "ask", work)

    def export(self, user: dict, owner: str) -> tuple[int, dict]:
        return self._guarded(user, owner, "export", lambda config: (200, {"answers": self.store.for_tenant(owner).answers()}))

    def erase(self, user: dict, owner: str) -> tuple[int, dict]:
        def work(config):
            result = erase_tenant(owner, {"answers": self.store})
            return (200 if result["done"] else 500), result
        return self._guarded(user, owner, "delete", work)
```

## What you have now

The whole product in one class. If the security department of a customer asks how something is done, you can show them the line.

One thing is missing: how does the service know who is calling?
