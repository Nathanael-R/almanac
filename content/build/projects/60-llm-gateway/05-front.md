---
title: Open the front door
stage: One door
file: front.py
gives: The first request goes all the way in and comes back with an answer
prod: You'll use the request id more than anything else in this file. It's in the reply, in every log line and in every [[trace]]. When someone says "it failed at ten past two", ask for the id and you'll find it in seconds.
deep: architecture#Following a request with failures in mind | observability#Trace the whole request
---
Now the four files meet. The front door is the only place that knows about headers and statuses. Everything behind it is one function: `app(request) -> reply`.

Remember that shape. In the next stages you will add a budget, a cache and logging, and each will be a **layer**: a function that takes an `app` and returns a new `app` with one more ability. This file will not change again.

```build
=== task
`handle` returns `(status, headers, body)`. Order: find the team, parse the body, call `app`. The reply body has `text`, `model`, `usage`, `cached` and `failed`, the models that were tried first. Once the team is known, add it as the header `x-team`. Every answer has an `x-request-id` header: the caller's own if it sent one of at most 64 characters, else a new one. A `GatewayError` becomes its status and body, with `retry-after` in whole seconds, rounded up. Anything unexpected becomes a 500 `internal` that shows nothing of the cause.
=== starter
import math, uuid
from errors import GatewayError
from messages import parse_request

def handle(app, keys, headers: dict, raw) -> tuple[int, dict, dict]:
    out = {"x-request-id": str(uuid.uuid4())}
    req = parse_request("unknown", raw)
    team = keys.authenticate(headers.get("authorization"))
    try:
        r = app(req)
        return 200, out, {"text": r.text}
    except Exception as e:
        return 500, out, {"error": str(e)}
=== lines
req = parse_request("unknown", raw) :: Work for a stranger. Ask who it is first, then read what they want. And use the team that comes back: here it is found and thrown away.
return 200, out, {"text": r.text} :: The caller needs to know what it cost and which model really answered. Otherwise nobody can explain a change in quality later.
{"error": str(e)} :: An unexpected exception can contain a file path, a database address, even a key. Say `internal`, give the id, and keep the details in the log.
=== check
A request comes back answered :: _go()[0] == 200 and _go()[2] == {"text": "hello", "model": "m1", "usage": {"input": 3, "output": 2}, "cached": False, "failed": []}
The app and the reply know the team :: _team() == "search" and _go()[1]["x-team"] == "search"
Strangers are stopped before anything is read :: _go(auth=None, raw="rubbish")[0] == 401
A bad body is a 400, not a crash :: _go(raw={"model": 5})[0] == 400
Errors keep their code :: _go(_raise(GatewayError(404, "unknown_model", "x")))[2]["error"]["code"] == "unknown_model"
Waiting time is rounded up :: _go(_raise(GatewayError(429, "slow_down", "x", 1.2)))[1]["retry-after"] == "2"
A crash tells the caller nothing :: _go(_raise(ValueError("postgres://admin:hunter2@db")))[0] == 500 and "hunter2" not in str(_go(_raise(ValueError("postgres://admin:hunter2@db"))))
Their id comes back :: _go(id="abc")[1]["x-request-id"] == "abc" and len(_go(id="z" * 500)[1]["x-request-id"]) < 65
=== helpers
from keys import KeyStore
from messages import Reply
_K = KeyStore(); _KEY = _K.issue("search")
_RAW = {"model": "smart", "messages": [{"role": "user", "content": "hi"}]}
def _fine(req): return Reply("hello", "m1", "alpha", 3, 2)
def _raise(e):
    def app(req): raise e
    return app
def _go(app=_fine, auth=_KEY, raw=_RAW, id=None):
    try: return handle(app, _K, {k: v for k, v in {"authorization": auth and f"Bearer {auth}", "x-request-id": id}.items() if v}, raw)
    except Exception as e: return (type(e).__name__, {}, {})
def _team():
    seen = []
    _go(lambda req: seen.append(req.team) or _fine(req)); return seen[0]
=== hint
One `try` around all three calls, with `except GatewayError as e` first and `except Exception` after it. `str(math.ceil(e.retry_after))`.
=== solution
import math, uuid
from errors import GatewayError
from messages import parse_request

def handle(app, keys, headers: dict, raw) -> tuple[int, dict, dict]:
    given = headers.get("x-request-id", "")
    out = {"x-request-id": given if 0 < len(given) <= 64 else str(uuid.uuid4())}
    try:
        team = keys.authenticate(headers.get("authorization"))
        out["x-team"] = team
        r = app(parse_request(team, raw))
    except GatewayError as e:
        if e.retry_after is not None:
            out["retry-after"] = str(math.ceil(e.retry_after))
        return e.status, out, e.body()
    except Exception:
        return 500, out, GatewayError(500, "internal", f"something broke here, quote {out['x-request-id']}").body()
    return 200, out, {"text": r.text, "model": r.model, "usage": {"input": r.input, "output": r.output},
                      "cached": r.cached, "failed": list(r.attempts)}
```

```play Stage 1, running: send it a request
pick who = good:The search team, none:Somebody without a key, old:A revoked key :: Who is calling
pick what = fine:A normal question, typo:A field with a typing error, long:A provider that is down :: What they send
look :: Look at the status and ask: whose turn is it now, the caller's or ours?
===
import world, view, json
from keys import KeyStore, key_hash
from front import handle
from adapters import call_alpha
world.calm()
ks = KeyStore(); key = ks.issue("search"); old = ks.issue("search"); ks.revoke(key_hash(old)[:8])
head = {"good": {"authorization": f"Bearer {key}"}, "none": {}, "old": {"authorization": f"Bearer {old}"}}[who]
raw = {"model": "smart", "messages": [{"role": "user", "content": "Summarise ticket 812"}]}
if what == "typo": raw["max_token"] = 50
if what == "long": world.TROUBLE["alpha"] = 529
status, headers, body = handle(lambda r: call_alpha(r, "alpha-small", 10), ks, head, raw)
view.figures([("Status", status, "good" if status == 200 else "bad")])
view.message("Body", json.dumps(body))
view.say(f"Quote this when you ask for help: `{headers['x-request-id'][:13]}…`")
```
