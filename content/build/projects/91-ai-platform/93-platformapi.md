---
title: Open for a hundred companies
stage: The working program
file: webapi.py
gives: A running product with keys, rights and proof, ready for the first customer
prod: Compare this with the API of any AI product you use. Keys, organisations, usage, export, delete: the pages of their documentation are the lines of this file.
deep: python-and-services | security | deployment
---
The last file of the last project. Keys tell who is calling. They are stored only as [[hash]]es, so a stolen database opens no doors.

After it, download the code, start it, and be the customer: ask, look at your usage, ask for someone else's data, and read what the log says about you.

```build
=== task
`Keys.issue(user)` returns a new secret key and stores only its sha256. `Keys.who(key)` returns the user or `None`. `respond(platform, keys, method, path, headers, raw)` returns `(status, dict)`: no valid key → 401. `POST /v1/ask` with `{"question"}`: 1 to 2,000 letters, else 422. `GET /v1/export`. `DELETE /v1/data`. `GET /v1/audit` for admins only (403), with the tenant's own lines. An optional header `x-tenant` names the company, else it is the user's own. Unknown path → 404.
=== starter
import hashlib, json, secrets

class Keys:
    def __init__(self):
        self.users = {}

    @staticmethod
    def _hash(key: str) -> str:
        return hashlib.sha256(key.encode()).hexdigest()

    def issue(self, user: dict) -> str:
        key = "sk_" + secrets.token_urlsafe(24)
        self.users[key] = user
        return key

    def who(self, key: str) -> dict | None:
        return self.users.get(self._hash(key))

def respond(platform, keys: Keys, method: str, path: str, headers: dict, raw: bytes) -> tuple[int, dict]:
    user = keys.who(headers.get("authorization", "").removeprefix("Bearer "))
    if not user:
        return 401, {"error": "Send a valid key."}
    owner = headers.get("x-tenant", user["tenant"])
    if (method, path) == ("POST", "/v1/ask"):
        try:
            body = json.loads(raw)
        except ValueError:
            body = None
        question = body.get("question") if isinstance(body, dict) else None
        if not isinstance(question, str) or not 1 <= len(question.strip()) <= 2000:
            return 422, {"error": "Send a question of 1 to 2,000 letters."}
        return platform.ask(user, owner, question.strip())
    if (method, path) == ("GET", "/v1/export"):
        return platform.export(user, owner)
    if (method, path) == ("DELETE", "/v1/data"):
        return platform.erase(user, owner)
    if (method, path) == ("GET", "/v1/audit"):
        if False:
            return 403, {"error": "Your role may not do this."}
        return 200, {"intact": platform.audit.intact(), "rows": platform.audit.for_tenant(user["tenant"])}
    return 404, {"error": "Not found."}
=== lines
self.users[key] = user :: Whoever gets a copy of this table has every customer's key.
if False: :: The log names who asked what and when. That is for admins.
=== check
No key, no entry :: _call("POST", "/v1/ask", {"question": "hi"}, key="nope")[0] == 401
Ask :: _call("POST", "/v1/ask", {"question": "hi"})[0] == 200
Only the hash is stored :: _stored() is False
Naming another company does not help :: _call("POST", "/v1/ask", {"question": "hi"}, tenant="globex")[0] == 404
Bad questions :: [_call("POST", "/v1/ask", b)[0] for b in ({}, {"question": ""}, {"question": "x" * 2001}, [])] == [422] * 4 and _call("POST", "/v1/ask", b"{")[0] == 422
The log is for admins, and only your own :: _audit() == (403, {"acme"})
Erase :: _call("DELETE", "/v1/data")[0] == 200
Unknown path :: _call("GET", "/v2")[0] == 404
=== helpers
from datastore import Store
from platformcore import Platform
def _set():
    p = Platform(Store(), {"acme": {"ring": 0}, "globex": {"ring": 1}}, {"new": "v2", "old": "v1", "ring": 1}, lambda m, v, q: (q, 0.1), lambda: "2026-03-14")
    k = Keys(); return p, k, k.issue({"name": "ada", "tenant": "acme", "role": "admin"}), k.issue({"name": "gus", "tenant": "globex", "role": "member"})
def _call(m, path, body=b"", key=None, tenant=None, on=None):
    p, k, a, g = on or _set(); h = {"authorization": f"Bearer {key or a}"}
    if tenant: h["x-tenant"] = tenant
    return respond(p, k, m, path, h, body if isinstance(body, bytes) else json.dumps(body).encode())
def _stored(): p, k, a, g = _set(); return a in str(k.users)
def _audit():
    s = _set(); _call("POST", "/v1/ask", {"question": "x"}, on=s); _call("POST", "/v1/ask", {"question": "x"}, key=s[3], on=s)
    return _call("GET", "/v1/audit", key=s[3], on=s)[0], {r["tenant"] for r in _call("GET", "/v1/audit", on=s)[1]["rows"]}
=== hint
`secrets.token_urlsafe(24)` makes a key nobody can guess.
=== solution
import hashlib, json, secrets

class Keys:
    def __init__(self):
        self.users = {}

    @staticmethod
    def _hash(key: str) -> str:
        return hashlib.sha256(key.encode()).hexdigest()

    def issue(self, user: dict) -> str:
        key = "sk_" + secrets.token_urlsafe(24)
        self.users[self._hash(key)] = user
        return key

    def who(self, key: str) -> dict | None:
        return self.users.get(self._hash(key))

def respond(platform, keys: Keys, method: str, path: str, headers: dict, raw: bytes) -> tuple[int, dict]:
    user = keys.who(headers.get("authorization", "").removeprefix("Bearer "))
    if not user:
        return 401, {"error": "Send a valid key."}
    owner = headers.get("x-tenant", user["tenant"])
    if (method, path) == ("POST", "/v1/ask"):
        try:
            body = json.loads(raw)
        except ValueError:
            body = None
        question = body.get("question") if isinstance(body, dict) else None
        if not isinstance(question, str) or not 1 <= len(question.strip()) <= 2000:
            return 422, {"error": "Send a question of 1 to 2,000 letters."}
        return platform.ask(user, owner, question.strip())
    if (method, path) == ("GET", "/v1/export"):
        return platform.export(user, owner)
    if (method, path) == ("DELETE", "/v1/data"):
        return platform.erase(user, owner)
    if (method, path) == ("GET", "/v1/audit"):
        if user["role"] != "admin":
            return 403, {"error": "Your role may not do this."}
        return 200, {"intact": platform.audit.intact(), "rows": platform.audit.for_tenant(user["tenant"])}
    return 404, {"error": "Not found."}
```
