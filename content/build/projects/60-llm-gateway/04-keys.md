---
title: Know who is asking
stage: One door
file: keys.py
gives: Every request belongs to a team, and a leaked key can be switched off
prod: Real systems also give keys an expiry date, their own permissions and a "last used" time, so you can remove the ones nobody uses. Inside a company you may not see keys at all, but short-lived tokens from the identity system (OIDC or workload identity).
deep: security#Secrets and system prompts | privacy-and-governance
---
Teams get a key from **us** and never see the provider's keys. That alone removes the worst habit in the company: one provider key, pasted into eleven repositories.

A key has to answer "which team is this?" thousands of times an hour. It must also be useless to somebody who steals the database.

```predict
Q: How do we store a team's key?
- As it is, so we can show it again if they lose it >> Whoever reads the table, or one old backup, can now act as every team.
- Encrypted >> Better, but the server that decrypts holds the means to decrypt them all.
+ Only its hash. If they lose it they get a new one >> We never need the key itself, only to recognise it. A [[hash]] can do that and nothing else.
```

```build
=== task
`issue` makes a new random key that starts with `gw_`, stores only its SHA-256 hash and returns the key once. `authenticate` takes the `Authorization` header and returns the team, or raises 401 `bad_key`. The message must be the same for a missing, unknown and revoked key. `revoke` takes the short id that `issue` stored: the first 8 characters of the hash.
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

**Passwords need a slow hash, this does not.** People choose weak passwords, so bcrypt or argon2 slow an attacker down on purpose. Our keys are 24 random bytes. Nobody guesses those, so a fast SHA-256 is right, and it runs on every single request.

**Why one message for all?** "Unknown key" and "revoked key" tell an attacker which of their stolen keys used to work.
