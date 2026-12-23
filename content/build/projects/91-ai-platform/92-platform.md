---
title: Every request, through every rule
stage: The working program
file: platformcore.py
gives: The whole product in one class: settings, rights, budget, version, answer, proof
prod: Read `ask` from top to bottom and you have the agenda of a security review at a large customer. They ask about each line, and you can show it.
deep: architecture | security | privacy-and-governance
---
The order is the point. Who are you, and may you? Can your company still pay? Which version do you get? Only then the model. And at the end, whatever happened, a line in the [[audit-log]]. The refused attempts are the interesting ones.

One detail: a stranger who asks for Acme's data hears "Not found", never "Not allowed". The second answer confirms that there is something to find.

```build
=== task
`Platform(store, tenants, release, model, today)`. `ask(user, owner, question)` returns `(status, body)`. In this order: `allowed_to` for `ask` (404 if the text is `Not found.`, else 403), the monthly budget from `config_for` (402 when it is used up), the version from `version_for`, `model(config["model"], version, question)` → `(text, cost)`, save, 200. `export(user, owner)` returns the answers. `erase(user, owner)` needs the right `delete` and uses `erase_tenant`. A failing model is 502. **Every** call adds one audit line with the status, also after errors, and without the question's text.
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
