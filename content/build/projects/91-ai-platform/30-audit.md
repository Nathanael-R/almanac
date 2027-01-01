---
title: An audit log nobody can rewrite
stage: The parts that do the work
file: auditlog.py
gives: Proof of who did what, even against your own administrators
prod: SOC 2, ISO 27001 and nearly every bank will ask you for an [[audit-log]]. Git links its entries with hashes in the same way. Keep the log somewhere your app can add to but can't edit.
deep: privacy-and-governance#Paperwork worth having | observability#What not to log
---
"Who exported our data on the third of March?" A customer asks this, perhaps their lawyer. You have a table in which it is written down. But who guarantees that nobody has removed a line from it? Your own administrators could.

An [[audit-log]] must be able to prove that it has not been changed.

## Every line holds on to the one before

The idea is simple. Each entry gets a [[hash]], a fingerprint of its content. And this content includes the fingerprint of the **previous** entry:

```python
import hashlib

previous = "start"
for action in ["ask", "export", "ask"]:
    mark = hashlib.sha256(f"{action}|{previous}".encode()).hexdigest()[:8]
    print(f"{action:7} previous {previous:8} hash {mark}")
    previous = mark
```

```output
ask     previous start    hash 59455420
export  previous 59455420 hash c7ab2756
ask     previous c7ab2756 hash 48199c69
```

The first and the third line have the same content and still different fingerprints, because different things come before them. Whoever changes a line changes its fingerprint. Then it no longer fits the next line, and that one no longer fits the one after. One would have to rewrite everything from there on. Git works in the same way.

## The fingerprint must cover everything

If only the action is included, somebody can change **who** did it, and nobody notices. So turn the whole entry into text, except for the fingerprint itself. The order of the keys must always be the same:

```python
import json

a = {"who": "ada", "action": "ask"}
b = {"action": "ask", "who": "ada"}
print(json.dumps(a) == json.dumps(b))
print(json.dumps(a, sort_keys=True) == json.dumps(b, sort_keys=True))
```

```output
False
True
```

## Check it

To check it, go through all lines from the beginning and calculate everything again. Does `previous` fit the line before? Does the fingerprint match the content?

```predict
Q: Somebody removes the **last** three lines. Does your check notice this?
- Yes, since a line is missing >> What is left is a correct chain. It is only shorter.
+ No, the rest still fits together >> So once an hour, send the newest fingerprint to another place that your administrators cannot reach. Then the gap shows up.
- Yes, because the last fingerprint is missing >> Who knows what the last one was?
```

```build
=== task
Four things are missing in `AuditLog`:

1. `_hash` covers only the action. Take the whole row except `"hash"`, as JSON with sorted keys.
2. `add` always writes `"start"` as `previous`. It must be the hash of the last row, if there is one.
3. `intact` checks only whether hashes exist. Go through the chain, and calculate again.
4. `for_tenant` returns everything. A customer may see only their own rows.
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

## What you have now

A diary that nobody can falsify without being noticed. Security departments ask for exactly this.

Remember the gap at the end: the newest fingerprint has to be kept somewhere else as well.

You can prove what happened. Can you also prove that something is **gone**?
