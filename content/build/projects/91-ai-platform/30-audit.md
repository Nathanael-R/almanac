---
title: A diary nobody can rewrite
stage: The parts that do the work
file: auditlog.py
gives: Proof of who did what, even against your own administrators
prod: SOC 2, ISO 27001 and nearly every bank will ask you for an [[audit-log]]. Git links its entries with hashes in the same way. Keep the log somewhere your app can add to but can't edit.
deep: privacy-and-governance#Paperwork worth having | observability#What not to log
---
"Who exported our data on the 3rd?" An ordinary table answers that, until somebody with database access removes a line. So each entry contains the [[hash]] of the one before. Change one line, and every later hash is wrong.

```build
=== task
`add` appends a row with `tenant, who, action, result`, `previous` (the last hash, or `"start"`) and `hash` over all of these. `intact` checks the whole chain. `for_tenant` returns only that customer's rows.
=== starter
import hashlib, json

class AuditLog:
    def __init__(self):
        self.rows = []

    def _hash(self, row: dict) -> str:
        return hashlib.sha256(row["action"].encode()).hexdigest()

    def add(self, tenant: str, who: str, action: str, result: str) -> None:
        row = {"tenant": tenant, "who": who, "action": action, "result": result, "previous": "start"}
        self.rows.append({**row, "hash": self._hash(row)})

    def intact(self) -> bool:
        return all(r["hash"] for r in self.rows)

    def for_tenant(self, tenant: str) -> list[dict]:
        return self.rows
=== lines
row["action"].encode() :: Only the action is protected. Change **who** did it, and nobody notices. Hash every field except the hash itself, with `sort_keys=True`.
"previous": "start" :: Without the chain, whole rows can disappear. Each must point to the one before.
return all(r["hash"] for r in self.rows) :: Checks that a hash exists, not that it is right. Compute it again and compare, and check that `previous` fits.
=== check
Intact when untouched :: _l().intact()
Notices a changed name :: _change(lambda r: r[0].update(who="nobody"))
Notices a missing row :: _change(lambda r: r.pop(1))
Notices a clever forger :: _change(_forge)
Customers see only theirs :: [r["action"] for r in _l().for_tenant("globex")] == ["ask"]
=== helpers
def _l():
    l = AuditLog(); l.add("acme", "bo", "export", "yes"); l.add("globex", "cy", "ask", "yes"); l.add("acme", "ada", "delete", "no"); return l
def _change(f):
    l = _l(); f(l.rows); return not l.intact()
def _forge(rows):
    rows[0]["who"] = "nobody"
    l = AuditLog(); rows[0]["hash"] = l._hash({k: v for k, v in rows[0].items() if k != "hash"})
=== hint
`_hash`: `json.dumps({k: v for k, v in row.items() if k != "hash"}, sort_keys=True)`. In `intact`, walk along with `previous = "start"`.
=== solution
import hashlib, json

class AuditLog:
    def __init__(self):
        self.rows = []

    def _hash(self, row: dict) -> str:
        body = {k: v for k, v in row.items() if k != "hash"}
        return hashlib.sha256(json.dumps(body, sort_keys=True).encode()).hexdigest()

    def add(self, tenant: str, who: str, action: str, result: str) -> None:
        previous = self.rows[-1]["hash"] if self.rows else "start"
        row = {"tenant": tenant, "who": who, "action": action, "result": result, "previous": previous}
        self.rows.append({**row, "hash": self._hash(row)})

    def intact(self) -> bool:
        previous = "start"
        for r in self.rows:
            if r["previous"] != previous or r["hash"] != self._hash(r):
                return False
            previous = r["hash"]
        return True

    def for_tenant(self, tenant: str) -> list[dict]:
        return [r for r in self.rows if r["tenant"] == tenant]
```

One gap is left: whoever removes the **last** rows leaves a correct, shorter chain. So the newest hash is sent somewhere else every hour.
