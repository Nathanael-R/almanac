---
title: The API: open it to the world
stage: One running service
file: api.py
node: guard
gives: A web page and an API that anyone with a token can use
prod: FastAPI would handle the routing and write the docs for you. You'd still have to decide who the caller is, what they're allowed to see, and how much an error message gives away.
deep: deployment | security | python-and-services
---
This is the last file. It turns your functions into a service that other people can reach over the network. An interface of this kind is called an **API**. Everything behind it trusts what this file says about **who is asking**. So there is one rule above all others: the customer is determined by the token, and never by the request.

## What can be asked

| Request | Result |
|---|---|
| `GET /` and `GET /live` | the page, and "I am alive". Open to all |
| `GET /documents` | the list of your own documents |
| `POST /documents?name=...` | upload |
| `DELETE /documents/<id>` | 204, or 404 if you have no such document |
| `POST /ask` | question in, answer out |
| `GET /answers` | the last 20 answers |

The word at the beginning is the method: `GET` reads, `POST` sends something, and `DELETE` removes. An address is taken apart like this:

```python
from urllib.parse import parse_qs, urlparse

url = urlparse("/documents?name=leave%20policy.txt")
print(url.path, "|", parse_qs(url.query).get("name", [""])[0])
print("/documents/12".rsplit("/", 1)[1])
```

```output
/documents | leave policy.txt
12
```

## Who is it?

The token is in a header, as `Bearer t-acme`. If it is missing or unknown, the answer is 401. There must be **no default**:

```python
tokens = {"t-acme": "acme"}
for header in ["Bearer t-acme", "Bearer guess", ""]:
    token = header.removeprefix("Bearer ")
    print(repr(header), "| friendly:", tokens.get(token, "acme"), "| right:", tokens.get(token))
```

```output
'Bearer t-acme' | friendly: acme | right: acme
'Bearer guess' | friendly: acme | right: None
'' | friendly: acme | right: None
```

With a friendly default, every stranger becomes Acme.

## Errors that give nothing away

If something unexpected happens, the text of the exception may contain table names, file paths, even passwords. This belongs in your log. The outside world gets a plain sentence and the status 500.

```predict
Q: A request contains `{"tenant": "globex", "question": "..."}`, and Acme's token. Whose documents are searched?
+ Acme's >> The token proves who it is. What the request says about itself is only a claim, so ignore it.
- Globex's >> Then anybody could read everything by changing one word. This kind of mistake leads the list of the most common security problems on the web.
- Nobody's, it is an error >> You could do it that way. But the extra field does no harm if you ignore it.
```

```build
=== task
In `respond`:

1. Answer `GET /live` without a token.
2. Return 401 if the token is missing or unknown.
3. Each tenant has a `Bucket(20, 1, clock)`. If it is empty, return 429.
4. After an unexpected exception, write the details to `service.log`, and return 500 with a plain sentence.

In `route`:

1. Show only the tenant's own documents and answers, without internal fields.
2. Add uploading and deleting (`upload` and `remove` do the work).
3. For `/ask`, take the tenant from the token. Return 422 if the JSON is broken, or if the question is not a text of 1 to 1,000 characters.
=== starter
import json
from urllib.parse import parse_qs, urlparse
from intake import remove, upload
from limits import Bucket

class Service:
    def __init__(self, store, pipeline, tokens: dict[str, str], clock, page: str = "", log=print):
        self.store, self.pipeline, self.tokens, self.clock, self.page, self.log = store, pipeline, tokens, clock, page, log
        self.buckets = {}

def reply(status: int, body):
    return status, "application/json", b"" if status == 204 else json.dumps(body).encode()

def route(service: Service, tenant: str, method: str, url, raw: bytes):
    store = service.store
    if (method, url.path) == ("GET", "/documents"):
        return reply(200, store.rows("SELECT * FROM documents"))
    if (method, url.path) == ("POST", "/ask"):
        body = json.loads(raw)
        return reply(200, service.pipeline.ask(body.get("tenant", tenant), body["question"]))
    return reply(404, {"detail": "Nothing lives here"})

def respond(service: Service, method: str, target: str, headers: dict, raw: bytes):
    url = urlparse(target)
    if (method, url.path) == ("GET", "/"):
        return 200, "text/html; charset=utf-8", service.page.encode()
    tenant = service.tokens.get(headers.get("authorization", "").removeprefix("Bearer "), "acme")
    try:
        return route(service, tenant, method, url, raw)
    except Exception as e:
        return reply(500, {"detail": str(e)})
=== lines
SELECT * FROM documents" :: Shows every customer's file names to every customer.
body.get("tenant", tenant) :: The request chooses its own tenant. The token must decide, alone.
"Bearer "), "acme") :: No token? Then you are Acme. A friendly default in the wrong place.
str(e) :: Tells an attacker your table names and file paths. Log it, and answer with a plain sentence.
=== check
The page and the health check are open :: _call("GET", "/", token=None)[0] == 200 and _call("GET", "/live", token=None)[0] == 200
No token, no entry :: _call("GET", "/documents", token=None)[0] == 401 and _call("GET", "/documents", token="guess")[0] == 401
Upload, then see it :: _flow() == (201, ["leave.txt"])
A question gets an answer :: _json(_call("POST", "/ask", {"question": "How many vacation days do employees get?"}))["state"] == "answered"
The body cannot choose the tenant :: _json(_call("POST", "/ask", {"question": "How many vacation days do employees get?", "tenant": "globex"}))["state"] == "answered"
Only your own documents :: _json(_call("GET", "/documents", token="t-globex")) == []
Bad questions :: [_call("POST", "/ask", b)[0] for b in ({"question": " "}, {"question": "x" * 1001}, {}, [])] == [422] * 4 and _call("POST", "/ask", b"{no")[0] == 422
Delete works once, and only for the owner :: _delete() == [404, 204, 404, 404]
Too many requests :: _flood() == (20, 429)
An accident reveals nothing :: _accident() == (500, False, True)
The history is there :: _history() == 1
=== helpers
import time, toolkit
from store import Store
from indexer import work_once
from pipeline import Pipeline
def _service(seed=True, log=lambda x: None):
    s = Store()
    if seed: upload(s, "acme", "handbook.txt", toolkit.HANDBOOK.encode(), 0)
    while work_once(s, "w", time.time, lambda ts: [toolkit.embed(t) for t in ts]) != "idle": pass
    return Service(s, Pipeline(s, toolkit.embed, toolkit.model, time.time), {"t-acme": "acme", "t-globex": "globex"}, lambda: 5.0, "<h1>Hi</h1>", log)
def _call(method, target, body=b"", token="t-acme", on=None):
    raw = body if isinstance(body, bytes) else json.dumps(body).encode()
    return respond(on or _service(), method, target, {"authorization": f"Bearer {token}"} if token else {}, raw)
def _json(r): return json.loads(r[2])
def _flow(): v = _service(False); a = _call("POST", "/documents?name=leave.txt", b"LEAVE\n\n25 days.", on=v)[0]; return a, [d["filename"] for d in _json(_call("GET", "/documents", on=v))]
def _delete(): v = _service(); return [_call("DELETE", "/documents/1", token="t-globex", on=v)[0], _call("DELETE", "/documents/1", on=v)[0], _call("DELETE", "/documents/1", on=v)[0], _call("DELETE", "/documents/abc", on=v)[0]]
def _flood(): v = _service(); cs = [_call("GET", "/documents", on=v)[0] for _ in range(21)]; return cs.count(200), cs[-1]
def _accident():
    seen = []; v = _service(log=seen.append); v.pipeline = None; c, _, b = _call("POST", "/ask", {"question": "hello?"}, on=v); return c, b"NoneType" in b, "NoneType" in " ".join(map(str, seen))
def _history(): v = _service(); _call("POST", "/ask", {"question": "Is there a gym?"}, on=v); return len(_json(_call("GET", "/answers", on=v)))
=== hint
`parse_qs(url.query).get("name", [""])[0]` reads the name. For DELETE, take the part after the last `/` and test it with `.isdigit()`. Broken JSON raises `ValueError`: catch it only around `json.loads`.
=== solution
import json
from urllib.parse import parse_qs, urlparse
from intake import remove, upload
from limits import Bucket

class Service:
    def __init__(self, store, pipeline, tokens: dict[str, str], clock, page: str = "", log=print):
        self.store, self.pipeline, self.tokens, self.clock, self.page, self.log = store, pipeline, tokens, clock, page, log
        self.buckets = {}

def reply(status: int, body):
    return status, "application/json", b"" if status == 204 else json.dumps(body).encode()

def route(service: Service, tenant: str, method: str, url, raw: bytes):
    store, path = service.store, url.path
    if (method, path) == ("GET", "/documents"):
        return reply(200, store.rows("SELECT id, filename, status, error FROM documents WHERE tenant = ? ORDER BY id", tenant))
    if (method, path) == ("POST", "/documents"):
        name = parse_qs(url.query).get("name", [""])[0]
        return reply(*upload(store, tenant, name, raw, service.clock()))
    if method == "DELETE" and path.startswith("/documents/"):
        doc = path.rsplit("/", 1)[1]
        if doc.isdigit() and remove(store, tenant, int(doc)):
            return reply(204, None)
        return reply(404, {"detail": "You have no such document"})
    if (method, path) == ("POST", "/ask"):
        try:
            body = json.loads(raw)
        except ValueError:
            body = None
        question = body.get("question") if isinstance(body, dict) else None
        if not isinstance(question, str) or not 0 < len(question.strip()) <= 1000:
            return reply(422, {"detail": "Send a question of 1 to 1,000 letters"})
        return reply(200, service.pipeline.ask(tenant, question.strip()))
    if (method, path) == ("GET", "/answers"):
        return reply(200, store.rows("SELECT question, state, ms, cost, spans FROM answers WHERE tenant = ? ORDER BY id DESC LIMIT 20", tenant))
    return reply(404, {"detail": "Nothing lives here"})

def respond(service: Service, method: str, target: str, headers: dict, raw: bytes):
    url = urlparse(target)
    if (method, url.path) == ("GET", "/"):
        return 200, "text/html; charset=utf-8", service.page.encode()
    if (method, url.path) == ("GET", "/live"):
        return reply(200, {"ok": True})
    tenant = service.tokens.get(headers.get("authorization", "").removeprefix("Bearer "))
    if not tenant:
        return reply(401, {"detail": "Send a valid token"})
    bucket = service.buckets.setdefault(tenant, Bucket(20, 1, service.clock))
    ok, wait = bucket.take()
    if not ok:
        return reply(429, {"detail": f"Too many requests. Try again in {wait:.0f} s"})
    try:
        return route(service, tenant, method, url, raw)
    except Exception as e:
        service.log(f"{method} {url.path} failed: {type(e).__name__}: {e}")
        return reply(500, {"detail": "Something went wrong on our side"})
```

## What you have built

A complete product. Download the code from the project page and run `python serve.py`. It opens on `localhost:8090`, with a page where you can upload a file, watch it go from `pending` to `ready`, and ask about it. `python serve.py exam` runs the exam.

To make it real, replace two functions in `toolkit.py`: `embed` with an embedding service, and `model` with a language model. Then find a new line for refusals with `pick_threshold`, because every model scores differently. No other file changes, and this shows that you have cut the parts in the right places.

If somebody asks you in an interview about a project, you now have a story: what went wrong, what you measured, and what you changed.

This service asks **one** provider for its answers. In a company with twenty such services, everyone would build their own retries, budgets and keys. The next project, **An LLM gateway**, does that once for all of them.
