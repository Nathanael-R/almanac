---
title: Open it to the world
stage: One running service
file: api.py
node: guard
gives: A web page and an API that anyone with a token can use
prod: FastAPI would handle the routing and write the docs for you. You'd still have to decide who the caller is, what they're allowed to see, and how much an error message gives away.
deep: deployment | security | python-and-services
---
The last file. Everything behind it trusts what this file says about **who is asking**, so there is one rule: the tenant comes from the token, never from the request.

```predict
Q: A request says `{"tenant": "globex", "question": "..."}` and carries Acme's token. Whose documents are searched?
+ Acme's >> The token proves who they are. The body only says what they would like. Ignore the tenant in the body.
- Globex's >> Then anybody reads anybody's documents by changing one word. This bug has a name, broken access control, and it leads the OWASP list of web risks.
```

```build
=== task
`respond` returns `(status, content type, bytes)`. Open to all: `GET /` (the page) and `GET /live`. Everything else needs `Authorization: Bearer <token>`, otherwise 401. Each tenant has a `Bucket(20, 1)`; empty → 429. `GET /documents` lists the tenant's own. `POST /documents?name=...` uploads the body. `DELETE /documents/<id>` → 204, or 404. `POST /ask` takes `{"question": ...}`: empty or longer than 1,000 letters → 422. `GET /answers` shows the last 20. An unexpected error → 500 without details, and the details go to `log`.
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

**It is a product now.** Download the finished code or your own from the project's page and run `python serve.py`. It opens on `localhost:8090` with a page where you upload a file, watch it go from `pending` to `ready`, and ask about it. `python serve.py exam` runs the exam.

To make it real, replace two functions: `toolkit.embed` with an embedding service and `toolkit.model` with a language model. Then find a new abstention threshold with `pick_threshold`, because every model scores differently. No other file changes, and that is how you know the parts are cut in the right places.
