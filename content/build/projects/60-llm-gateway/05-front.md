---
title: The front door: from headers to an answer
stage: One door
file: front.py
gives: The first request goes all the way in and comes back with an answer
prod: You'll use the request id more than anything else in this file. It's in the reply, in every log line and in every [[trace]]. When someone says "it failed at ten past two", ask for the id and you'll find it in seconds.
deep: architecture#Following a request with failures in mind | observability#Trace the whole request
---
Errors, requests, adapters, keys: now they meet. The front door is the only place that knows about headers and status codes. Everything behind it is a single function: `app(request)` returns a `reply`.

Remember this shape. In the next stages you add a budget, a cache and more, and each will be a **layer**: a function that takes an `app` and returns a new `app` that can do one thing more. The front door never has to change for that.

## The order

1. **Who are you?** Before anything else. Strangers should not cause any work.
2. **What do you want?** `parse_request`, with the team from the key.
3. **Do it**: `app(...)`.

## One try, two kinds of failure

A `GatewayError` was meant for the caller, so pass it on. Every other exception is a surprise, and its text is **not** meant for them:

```python
from errors import GatewayError

def answer(work):
    try:
        return 200, work()
    except GatewayError as e:
        return e.status, e.body()
    except Exception:
        return 500, "something broke here"

def bad_model(): raise GatewayError(404, "unknown_model", "no such model")
def bug(): raise ValueError("cannot reach postgres://admin:hunter2@db")

print(answer(bad_model))
print(answer(bug))
```

```output
(404, {'error': {'code': 'unknown_model', 'message': 'no such model'}})
(500, 'something broke here')
```

The second one contained a password. It stays inside. The order matters as well: the more specific `except` must come first.

## A name for each request

Every answer gets an `x-request-id`. If somebody says "it failed at ten past two", ask for the id, and you find the request in seconds. If the caller has sent an id already, use that one, so both logs can be compared. But not if it is longer than 64 characters.

```python
import math, uuid

print(len(str(uuid.uuid4())), math.ceil(1.2))
```

```output
36 2
```

`uuid4` makes an id that is practically unique. `ceil` rounds up, because a waiting time that is rounded down is too short.

```predict
Q: A request without a valid key has an enormous, broken body. Which error should come back?
- 400, because the body is broken >> Then you have read and checked the work of a stranger.
+ 401, and nobody has looked at the body >> First who, then what. This saves work, and tells strangers nothing.
- 500, because both are wrong >> Nothing is wrong with your service.
```

```build
=== task
`handle` returns `(status, headers, body)`:

1. `x-request-id` is in every answer: the caller's own if it has 1 to 64 characters, and otherwise a new one.
2. Find the team first, and add it to the headers as `x-team`. Then parse the body and call `app`.
3. The body of a good answer has `text`, `model`, `usage` (with `input` and `output`), `cached` and `failed` (the list of `attempts`).
4. A `GatewayError` becomes its status and body, and `retry-after` in whole seconds, rounded up, if there is one.
5. Everything else becomes 500 `internal`, without the cause.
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

## What you have now

The first stage is running. In the experiment, send it good and bad requests, and see how it reacts.

But at the moment, it knows only one model. In the next stage, it learns to deal with a provider that is having a bad day. The first step is that teams stop asking for a certain model at all.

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
