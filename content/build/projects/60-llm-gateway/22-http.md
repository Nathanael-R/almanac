---
title: Speak HTTP
stage: Run it for real
file: server.py
gives: Any program in any language can call it, and Kubernetes can look after it
prod: You'd use FastAPI or a Go server for the routing. You'd still have to choose the size limit, decide what each health check means, and make sure you can shut down without cutting anyone off.
deep: deployment | python-and-services#The shape of an AI service
---
The last layer turns bytes into requests. Two of its paths are not for users at all. They are for the system that runs your container:

- **`/live`**: "Is this process stuck?" If not answered, it is killed and restarted.
- **`/ready`**: "Should it get traffic now?" If not, it is left alone until it says yes.

```predict
Q: Both providers are down. What should `/ready` say?
- "No", because we cannot answer anything >> All your servers say no at the same moment. The load balancer has nobody left, and callers get a bare connection error instead of your clear 503 with a waiting time.
+ "Yes", we are fine and can explain the problem >> Report only what restarting or avoiding **this one** server would improve. A health check that asks other systems turns their outage into yours: a [[cascading-failure]].
```

```build
=== task
`respond` returns `(status, headers, body)`, where the body is bytes or, for streams, an iterator of bytes. Paths: `GET /live` always 200; `GET /ready` 200, or 503 while `gateway.draining`; `GET /metrics` as text; `POST /v1/chat` through `gateway.door`; `POST /v1/stream` as `text/event-stream`. More than 1,000,000 bytes → 413 `too_large`. Broken JSON → 400 `bad_request`. Unknown path → 404 `not_found`. Known path, wrong method → 405 `wrong_method`.
=== starter
import json
from errors import GatewayError

MOST = 1_000_000
PATHS = {"/live": "GET", "/ready": "GET", "/metrics": "GET", "/v1/chat": "POST", "/v1/stream": "POST"}

def as_json(status: int, body: dict, headers: dict | None = None):
    return status, {"content-type": "application/json", **(headers or {})}, json.dumps(body).encode()

def respond(gateway, method: str, path: str, headers: dict, raw: bytes):
    if path == "/live":
        return as_json(200, {"ok": True})
    if path == "/ready":
        ok = any(b.state() == "closed" for b in gateway.breakers.values())
        return as_json(200 if ok else 503, {"ok": ok})
    body = json.loads(raw)
    if path == "/v1/chat":
        status, head, out = gateway.door(headers, body)
        return as_json(status, out, head)
    return 200, {"content-type": "text/event-stream"}, gateway.stream(headers, body)
=== lines
any(b.state() == "closed" :: Takes every server out when the providers are down. Look at `gateway.draining`, nothing else.
body = json.loads(raw) :: Reads any amount, from anybody, and answers broken JSON with a crash. First the path, then the method, then the size, then the content.
gateway.stream(headers, body) :: Gives text, but the network wants bytes. And if `stream` raises a `GatewayError`, before the first word, there is still time for a proper status.
=== check
Alive, even while stopping :: _get("/live")[0] == 200 and _get("/live", draining=True)[0] == 200
Not ready while stopping :: _get("/ready")[0] == 200 and _get("/ready", draining=True)[0] == 503
Ready although the providers are down :: _outage() == 200
A chat goes through :: _post("/v1/chat")[0] == 200 and "text" in json.loads(_post("/v1/chat")[2])
A stream is bytes :: b"".join(_post("/v1/stream")[2]).endswith(b"data: [DONE]\n\n")
A stream without a key is a 401 :: _post("/v1/stream", key=False)[0] == 401
Broken JSON :: _code(_post("/v1/chat", raw=b"{nope")) == (400, "bad_request")
Too large :: _code(_post("/v1/chat", raw=b"x" * 1_000_001)) == (413, "too_large")
Unknown path and wrong method :: _code(_get("/v2")) == (404, "not_found") and _code(_get("/v1/chat")) == (405, "wrong_method")
Metrics are text :: _get("/metrics")[1]["content-type"].startswith("text/plain") and b"gateway_ms_bucket" in _get("/metrics")[2]
=== helpers
import world
from gateway import Gateway
from keys import KeyStore
def _g(draining=False):
    world.calm(); ks = KeyStore(); g = Gateway('{"routes": {"smart": ["alpha-large"]}, "budgets": {"a": 5}}', ks, world.open_db(), world.clock, lambda: 0.5, lambda s: None); g.key = ks.issue("a"); g.draining = draining; return g
def _get(p, draining=False): return respond(_g(draining), "GET", p, {}, b"")
def _post(p, raw=None, key=True):
    g = _g(); return respond(g, "POST", p, {"authorization": f"Bearer {g.key}"} if key else {}, raw or b'{"model": "smart", "messages": [{"role": "user", "content": "hi"}]}')
def _code(r): return r[0], json.loads(r[2])["error"]["code"]
def _outage():
    g = _g(); [b.record(False) for b in g.breakers.values() for _ in range(9)]; return respond(g, "GET", "/ready", {}, b"")[0]
=== hint
Put the POST part in `try` with `except GatewayError as e: return as_json(e.status, e.body())`, and raise `GatewayError` for 404, 405, 413 and broken JSON inside it too. Bytes: `(f.encode() for f in gateway.stream(...))` starts late, so call `gateway.stream` on its own line first.
=== solution
import json
from errors import GatewayError

MOST = 1_000_000
PATHS = {"/live": "GET", "/ready": "GET", "/metrics": "GET", "/v1/chat": "POST", "/v1/stream": "POST"}

def as_json(status: int, body: dict, headers: dict | None = None):
    return status, {"content-type": "application/json", **(headers or {})}, json.dumps(body).encode()

def as_bytes(frames):
    try:
        for f in frames:
            yield f.encode()
    finally:
        frames.close()

def respond(gateway, method: str, path: str, headers: dict, raw: bytes):
    try:
        if path not in PATHS:
            raise GatewayError(404, "not_found", f"nothing lives at {path}")
        if method != PATHS[path]:
            raise GatewayError(405, "wrong_method", f"use {PATHS[path]} for {path}")
        if path == "/live":
            return as_json(200, {"ok": True})
        if path == "/ready":
            return as_json(503 if gateway.draining else 200, {"ok": not gateway.draining})
        if path == "/metrics":
            return 200, {"content-type": "text/plain; version=0.0.4"}, gateway.metrics.render().encode()
        if len(raw) > MOST:
            raise GatewayError(413, "too_large", f"at most {MOST} bytes")
        try:
            body = json.loads(raw)
        except ValueError:
            raise GatewayError(400, "bad_request", "the body is not valid JSON") from None
        if path == "/v1/chat":
            status, head, out = gateway.door(headers, body)
            return as_json(status, out, head)
        frames = gateway.stream(headers, body)
        return 200, {"content-type": "text/event-stream", "cache-control": "no-store"}, as_bytes(frames)
    except GatewayError as e:
        return as_json(e.status, e.body())
```

**How a server stops well.** It gets a signal, sets `draining = True`, and `/ready` says no. New requests go elsewhere. It finishes what it has, and only then exits. Without this, every deployment cuts off everyone who was in the middle of an answer.

The file `serve.py` is given: it connects `respond` to Python's own web server. Download the project from its page, run `python serve.py`, and your gateway answers on `localhost:8080`.
