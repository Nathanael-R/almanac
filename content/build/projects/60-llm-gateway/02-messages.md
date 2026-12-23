---
title: Check the request at the door
stage: One door
file: messages.py
gives: Bad requests stop here, with a sentence that says what to fix
prod: In Python this is usually a **Pydantic** model, and FastAPI answers 422 for you. The idea is older: *parse, don't validate*. After this line the rest of the code gets a `Request`, never a loose dictionary that may or may not have the field.
deep: python-and-services#Validate at the edges | tokens
---
Everything inside the gateway will trust the request. So it has to be checked **once, at the edge**, and turned into an object that cannot be half right.

The fields say a lot about what a gateway must know. `max_tokens` is the only thing that limits the cost of an answer. `team` does not come from the body: a caller could write any name there. It comes from the key, in two steps from now.

```build
=== task
`parse_request` returns a `Request`, or raises `GatewayError(400, "bad_request", ...)` naming the field. `messages` must be a non-empty list with string `content` and role `user` or `assistant`. `max_tokens` is optional, 1024 by default, from 1 to 8192. Unknown fields are refused. `size` estimates tokens: all characters, system included, divided by 4, plus 1.
=== starter
from dataclasses import dataclass
from errors import GatewayError

@dataclass(frozen=True)
class Request:
    team: str
    model: str
    messages: tuple
    system: str = ""
    max_tokens: int = 1024
    cache: bool = False

@dataclass(frozen=True)
class Reply:
    text: str
    model: str
    provider: str
    input: int
    output: int
    stop: str = "done"
    attempts: tuple = ()
    cached: bool = False

FIELDS = {"model", "messages", "system", "max_tokens", "cache"}

def parse_request(team: str, raw: dict) -> Request:
    return Request(team, raw["model"], tuple(raw["messages"]), raw.get("system", ""), raw.get("max_tokens", 1024))

def size(req: Request) -> int:
    return len(req.messages[-1]["content"]) // 4 + 1
=== lines
raw["model"] :: Without a model this raises `KeyError`. The caller sees "500, internal error" and opens a ticket with you, for a typing error of theirs.
raw.get("max_tokens", 1024) :: Accepts `-5`, `"many"` and `True`. In Python `True` is an `int`, so check `type(n) is int`. Dropping `cache` here is a second bug: the caller asks for something and is silently ignored.
req.messages[-1] :: Counts only the last message. The whole history is sent and paid for, every time.
=== check
A good request comes through :: parse_request("search", {"model": "smart", "messages": [_m("hi")], "cache": True}) == Request("search", "smart", ({"role": "user", "content": "hi"},), cache=True)
No model :: "model" in _bad({"messages": [_m("hi")]})
No messages :: "messages" in _bad({"model": "smart", "messages": []})
A wrong role :: "role" in _bad({"model": "smart", "messages": [{"role": "system", "content": "x"}]})
Text that is not text :: "content" in _bad({"model": "smart", "messages": [{"role": "user", "content": 7}]})
max_tokens has limits :: all("max_tokens" in _bad({"model": "smart", "messages": [_m("hi")], "max_tokens": n}) for n in (0, -5, 99999, "many", True))
Typing errors are named :: "max_token" in _bad({"model": "smart", "messages": [_m("hi")], "max_token": 5})
Not even a dictionary :: _bad([1, 2]) != "accepted"
Size counts everything sent :: size(Request("t", "m", (_m("a" * 40), _m("b" * 40)), system="c" * 20)) == 26
=== helpers
def _m(t): return {"role": "user", "content": t}
def _bad(raw):
    try: parse_request("t", raw)
    except GatewayError as e: return e.message if (e.status, e.code) == (400, "bad_request") else "wrong error"
    return "accepted"
=== hint
Write a small helper inside: `def need(ok, why): if not ok: raise GatewayError(400, "bad_request", why)`. Then one `need(...)` line per rule. Unknown fields: `set(raw) - FIELDS`.
=== solution
from dataclasses import dataclass
from errors import GatewayError

@dataclass(frozen=True)
class Request:
    team: str
    model: str
    messages: tuple
    system: str = ""
    max_tokens: int = 1024
    cache: bool = False

@dataclass(frozen=True)
class Reply:
    text: str
    model: str
    provider: str
    input: int
    output: int
    stop: str = "done"
    attempts: tuple = ()
    cached: bool = False

FIELDS = {"model", "messages", "system", "max_tokens", "cache"}

def parse_request(team: str, raw: dict) -> Request:
    def need(ok, why):
        if not ok: raise GatewayError(400, "bad_request", why)
    need(isinstance(raw, dict), "the body must be a JSON object")
    unknown = sorted(set(raw) - FIELDS)
    need(not unknown, f"unknown field: {', '.join(unknown)}")
    need(isinstance(raw.get("model"), str) and raw["model"], "model must be a name")
    messages = raw.get("messages")
    need(isinstance(messages, list) and messages, "messages must be a list with at least one message")
    for i, m in enumerate(messages):
        need(isinstance(m, dict) and m.get("role") in ("user", "assistant"), f"messages[{i}].role must be user or assistant")
        need(isinstance(m.get("content"), str), f"messages[{i}].content must be text")
    system, most, cache = raw.get("system", ""), raw.get("max_tokens", 1024), raw.get("cache", False)
    need(isinstance(system, str), "system must be text")
    need(type(most) is int and 1 <= most <= 8192, "max_tokens must be a whole number from 1 to 8192")
    need(isinstance(cache, bool), "cache must be true or false")
    clean = tuple({"role": m["role"], "content": m["content"]} for m in messages)
    return Request(team, raw["model"], clean, system, most, cache)

def size(req: Request) -> int:
    return (len(req.system) + sum(len(m["content"]) for m in req.messages)) // 4 + 1
```

**Why refuse unknown fields?** Somebody writes `max_token` without the s. If you ignore it, they get answers up to 1024 tokens and a bill they do not understand. A loud no on the first try is the friendly choice.

**Why is `size` only an estimate?** The real count needs each provider's [[tokenizer]]. Four characters per token is good enough to choose a model or reserve money. The invoice uses the provider's own numbers.
