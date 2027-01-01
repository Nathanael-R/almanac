---
title: Open the door: keys and addresses
stage: The working program
file: webapi.py
gives: A running product with keys, rights and proof, ready for the first customer
prod: Compare this with the API docs of any AI product you use. You'll find the same pages: keys, organisations, usage, export, delete.
deep: python-and-services | security | deployment
---
Your customers do not call your Python functions. They send requests over the internet, with a **key** that shows who they are. This is the last part of the last project.

## Keys that open nothing if they are stolen

You create a key, a long random text, and give it to the customer. What do you store?

```predict
Q: Somebody steals your database, in which all the keys are written. What can they do?
- Nothing without the customers' passwords >> The key **is** the password.
+ Appear as any customer, and see everything >> So never store the key itself, only its hash. When somebody calls, you calculate the hash and compare. You cannot get from the hash back to the key.
- Only read, and not change >> The key can do whatever its owner can.
```

```python
import hashlib

users = {}
key = "sk_example"
users[hashlib.sha256(key.encode()).hexdigest()] = "ada"
print("stored:", [k[:12] + "..." for k in users])
for sent in ["sk_example", "sk_wrong"]:
    print(sent, "->", users.get(hashlib.sha256(sent.encode()).hexdigest()))
```

```output
stored: ['2408e9af1eb5...']
sk_example -> ada
sk_wrong -> None
```

So the customer sees their key exactly once. If they lose it, they get a new one. Now you know why it is like this everywhere.

## The addresses

| Request | What it does |
|---|---|
| `POST /v1/ask` | ask a question |
| `GET /v1/export` | get all your answers |
| `DELETE /v1/data` | delete everything |
| `GET /v1/audit` | read the diary, admins only |

`respond` translates between the internet and your `Platform`. It decides hardly anything itself. All the rules are in one place, and that is not here:

```python
from datastore import Store
from platformcore import Platform
from tenantconfig import TENANTS
from webapi import Keys, respond

p = Platform(Store(), {n: {"ring": 2} for n in TENANTS}, {"new": "v2", "old": "v1", "ring": 2}, lambda m, v, q: ("hi!", 1.0), lambda: "2026-03-14")
keys = Keys()
ada = {"authorization": "Bearer " + keys.issue({"name": "ada", "tenant": "acme", "role": "member"})}
print(respond(p, keys, "POST", "/v1/ask", {}, b'{"question": "hi"}'))
print(respond(p, keys, "POST", "/v1/ask", ada, b'{"question": "hi"}'))
print(respond(p, keys, "POST", "/v1/ask", {**ada, "x-tenant": "globex"}, b'{"question": "hi"}'))
print(respond(p, keys, "POST", "/v1/ask", ada, b"oops"))
```

```output
(401, {'error': 'Send a valid key.'})
(200, {'answer': 'hi!', 'version': 'v2', 'region': 'eu'})
(404, {'error': 'Not found.'})
(422, {'error': 'Send a question of 1 to 2,000 letters.'})
```

The third is the curious person from lesson 2 again. They name another company, and learn nothing.

```build
=== task
Two doors are still open:

1. `issue` stores the key itself. Store only its hash. `self._hash(key)` calculates it.
2. Everybody may read the diary. Only users with the role `"admin"` may, and all others get a 403.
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

## What you have built

You have a platform for a hundred companies. Each has its own settings and rights, and is protected from noisy neighbours. There is a diary that nobody can change in secret. And if somebody leaves, nothing is left behind.

Download the project, start it, and be the customer yourself. Ask something. Try to see the data of somebody else. Then read what the diary says about you.

## And now?

This was the last project. In the first one, you turned a name into a greeting. By now you know what is behind the large words: agents, retrieval, fine-tuning, evaluation. You have written a small version of nearly every one of them yourself.

You learn the rest with something of your own. Take a problem that annoys you or somebody you know. Build the smallest version that helps, and give it to one person. Then watch them use it, without saying anything. This will teach you more than any further project here.
