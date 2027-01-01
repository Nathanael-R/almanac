---
title: API keys: know who is asking
stage: One door
file: keys.py
gives: Every request belongs to a team, and a leaked key can be switched off
prod: Real systems also give keys an expiry date, their own permissions and a "last used" time, so you can remove the ones nobody uses. Inside a company you may not see keys at all, but short-lived tokens from the identity system (OIDC or workload identity).
deep: security#Secrets and system prompts | privacy-and-governance
---
The teams get a key from **you**, and never see the keys of the providers. This alone removes a bad habit: one provider key that has been copied into eleven projects, and that nobody dares to change.

Your key has to do two things. It must answer the question "Which team is this?" thousands of times an hour. And it must be useless to somebody who steals your database.

```predict
Q: How do we store a team's key?
- As it is, so that we can show it again if they lose it >> Whoever reads the table, or an old backup, can now act as every team.
- Encrypted >> Better, but the server that decrypts one has the means to decrypt them all.
+ Only its hash. If they lose it, they get a new one >> We never need the key itself, only to recognise it. A [[hash]] can do that and nothing else.
```

## Make it, and keep only the fingerprint

`secrets` is Python's module for random values that nobody can predict. (The module `random` is made for games. Its numbers can be calculated.)

```python
import hashlib, secrets

key = "gw_" + secrets.token_urlsafe(24)
print(len(key), key.startswith("gw_"))

stored = {hashlib.sha256(b"gw_example").hexdigest(): "search"}
for guess in [b"gw_example", b"gw_wrong"]:
    print(guess, "->", stored.get(hashlib.sha256(guess).hexdigest()))
```

```output
35 True
b'gw_example' -> search
b'gw_wrong' -> None
```

When a key arrives, you calculate its hash, and look for that. The beginning `gw_` helps scanners that look for keys in published code.

## Reading the header

The key comes in the header `Authorization`, as `Bearer gw_...`. `partition` cuts a text at the first space, and never fails, even if there is none:

```python
for header in ["Bearer gw_123", "nonsense", ""]:
    print(header.partition(" "))
```

```output
('Bearer', ' ', 'gw_123')
('nonsense', '', '')
('', '', '')
```

## Always the same no

A missing key, an unknown one and a revoked one get exactly the same message. If you wrote "this key has been revoked", a thief would learn which of the stolen keys used to be real.

```build
=== task
1. `issue(team)`: make a random key that begins with `gw_`. Store a row under its **hash**, with `id` (the first 8 characters of the hash), `team` and `live`. Return the key, once.
2. `authenticate(header)`: return the team, or raise 401 `bad_key`, always with the same message.
3. `revoke(id)`: switch off the row with this `id`.
=== starter
import hashlib, secrets
from errors import GatewayError

class KeyStore:
    def __init__(self):
        self.rows = {}

    def issue(self, team: str) -> str:
        key = f"gw_{team}_{len(self.rows)}"
        self.rows[key] = {"id": key, "team": team, "live": True}
        return key

    def authenticate(self, header: str | None) -> str:
        key = header.removeprefix("Bearer ")
        return self.rows[key]["team"]

    def revoke(self, id: str) -> None:
        self.rows[id]["live"] = False
=== lines
f"gw_{team}_{len(self.rows)}" :: Anyone can guess the next one. Use `secrets.token_urlsafe(24)`. Never `random`: it is made for games and can be predicted. The prefix `gw_` stays, so that scanners can find leaked keys in code.
self.rows[key] = :: Stores the key itself. Store the hash as the key of the dictionary.
return self.rows[key]["team"] :: Raises `KeyError` for an unknown key, and never looks at `live`. A revoked key would work forever.
=== check
Keys cannot be guessed :: len(_ks().issue("a")) > 30 and _ks().issue("a").startswith("gw_") and _ks().issue("a") != _ks().issue("a")
The team comes back :: _ok()
The key itself is stored nowhere :: _hidden()
Missing, unknown and malformed look the same :: len({_no(h) for h in (None, "", "Bearer nope", "Basic abc", "Bearer ")}) == 1 and "401" in _no(None)
A revoked key stops at once :: _revoked() == _no(None)
Only that key is revoked :: _other()
=== helpers
def _ks(): return KeyStore()
def _ok():
    s = KeyStore(); k, j = s.issue("search"), s.issue("mobile"); return (s.authenticate(f"Bearer {k}"), s.authenticate(f"Bearer {j}")) == ("search", "mobile")
def _hidden():
    s = KeyStore(); k = s.issue("search"); return k not in repr(s.rows) and k[3:] not in repr(s.rows)
def _no(h, s=None):
    try: return (s or KeyStore()).authenticate(h)
    except GatewayError as e: return f"{e.status} {e.code} {e.message}"
def _id(k): return hashlib.sha256(k.encode()).hexdigest()[:8]
def _revoked():
    s = KeyStore(); k = s.issue("a"); s.revoke(_id(k)); return _no(f"Bearer {k}", s)
def _other():
    s = KeyStore(); k, j = s.issue("a"), s.issue("a"); s.revoke(_id(k)); return s.authenticate(f"Bearer {j}") == "a"
=== hint
A helper `_hash(key)`: `hashlib.sha256(key.encode()).hexdigest()`. In `authenticate`: `row = self.rows.get(_hash(...))`, and one single `raise` for all the bad cases. `revoke` looks for the row whose `id` matches.
=== solution
import hashlib, secrets
from errors import GatewayError

def key_hash(key: str) -> str:
    return hashlib.sha256(key.encode()).hexdigest()

class KeyStore:
    def __init__(self):
        self.rows = {}

    def issue(self, team: str) -> str:
        key = "gw_" + secrets.token_urlsafe(24)
        h = key_hash(key)
        self.rows[h] = {"id": h[:8], "team": team, "live": True}
        return key

    def authenticate(self, header: str | None) -> str:
        scheme, _, key = (header or "").partition(" ")
        row = self.rows.get(key_hash(key)) if scheme == "Bearer" and key else None
        if not row or not row["live"]:
            raise GatewayError(401, "bad_key", "missing or invalid gateway key")
        return row["team"]

    def revoke(self, id: str) -> None:
        for row in self.rows.values():
            if row["id"] == id:
                row["live"] = False
```

## What you have now

Every request belongs to a team, and a leaked key can be switched off in seconds.

Perhaps you have heard that passwords need a **slow** hash. That is true, because people choose weak passwords. Your keys are 24 random bytes, and nobody guesses those. So the fast SHA-256 is right here, where it runs for every request.

Now you have four files. The next one brings them together.
