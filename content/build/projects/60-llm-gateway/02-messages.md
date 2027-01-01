---
title: Validate the request at the door
stage: One door
file: messages.py
gives: Bad requests stop here, with a sentence that says what to fix
prod: In Python you'd normally use a **Pydantic** model here, and FastAPI would send back the 422 for you. After this line, the rest of the code has a proper `Request` and doesn't need to keep checking whether a field exists.
deep: python-and-services#Validate at the edges | tokens
---
A request arrives as JSON from a program that you do not control. The field `model` may be missing. `max_tokens` may be `-5`, or the word "many". If you let this pass, it breaks something deep inside, with a message that nobody understands.

So check everything **once**, at the edge, and turn it into an object that cannot be half right. After that, no other file has to ask whether a field exists.

## A frozen dataclass

`frozen=True` makes an object that nobody can change afterwards. For a request that passes through many layers, that is reassuring:

```python
from dataclasses import dataclass

@dataclass(frozen=True)
class Order:
    item: str
    count: int = 1

order = Order("tea")
print(order)
try:
    order.count = 5
except Exception as e:
    print(type(e).__name__)
```

```output
Order(item='tea', count=1)
FrozenInstanceError
```

## A little trap: True is a number

In Python, `True` counts as the number 1. `isinstance` therefore lets it through. With `type(...) is int` you exclude it:

```python
for value in [5, True, "many"]:
    print(repr(value), isinstance(value, int), type(value) is int)
```

```output
5 True True
True True False
'many' False False
```

## Say no to unknown fields

Somebody writes `max_token`, without the s. If you ignore it, they get long answers and a bill they do not understand. If you say "unknown field: max_token", they have corrected it in a minute. With sets, you find such names easily:

```python
print(sorted({"model": "smart", "max_token": 5}.keys() - {"model", "max_tokens"}))
```

```output
['max_token']
```

The team is not a field either. Anybody could write any name there. It will come from the key, in lesson 4.

```predict
Q: `model` is missing, and nothing checks it. What does the calling team see?
- "The model is missing" >> Nobody has written this sentence yet.
+ A 500, because `raw["model"]` raises a `KeyError` >> They think **your** service is broken, and call you, because of their own typing mistake.
- An answer from the cheapest model >> Only if somebody had programmed a default. Then nobody would notice the mistake.
```

```build
=== task
`parse_request(team, raw)` returns a `Request`, or raises `GatewayError(400, "bad_request", ...)` with the name of the field in the message:

1. `raw` must be a dictionary without unknown fields.
2. `model` must be text, and not empty.
3. `messages` must be a list that is not empty. Each one needs the role `user` or `assistant`, and text as `content`.
4. `system` is text, `cache` is true or false. `max_tokens` is a whole number from 1 to 8192, and 1024 if it is missing.

`size(req)` estimates the tokens: all characters, `system` included, divided by 4 (`//`), plus 1.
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

## What you have now

A `Request` that everyone inside can trust. Its `size` is only an estimate, because each provider counts with its own [[tokenizer]]. It is good enough to choose a model or to reserve money. For the bill, you use the provider's real numbers.

Next, the request has to be translated, because the two providers speak different dialects.
