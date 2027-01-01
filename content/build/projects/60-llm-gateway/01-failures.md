---
title: Error codes: decide how it fails
stage: One door
file: errors.py
gives: One list of everything that can go wrong, in words a caller can act on
prod: When you try out a gateway, read its error codes first. `402`, `429` and `503` each need a different reaction, and other teams will write code and alerts around yours. That makes them hard to change later.
deep: reliability#Assume failure | model-apis
---
Most people begin with the case where everything works. For a gateway, it is better to begin with the opposite. Every other file will need errors, and the teams will write code that reacts to yours. So first decide what can go wrong, and what you say about it.

## Only three reactions

However many errors there are, the caller can do only one of three things:

| The caller should | Our status | Example |
|---|---|---|
| change the request | 400, 401, 404 | the text is too long |
| wait, then try again | 429, 503, 504 | the provider is overloaded |
| call us | 500, 502 | **our** key has expired |

A good error tells them which one it is. The [[status-code]] does this for programs.

## An exception that carries more than a text

Your own exception is a class that inherits from `Exception`. You can give it any fields you like:

```python
class ShopError(Exception):
    def __init__(self, code, message):
        super().__init__(message)
        self.code = code

try:
    raise ShopError("sold_out", "There are no tickets left")
except ShopError as e:
    print(e.code, "|", e)
```

```output
sold_out | There are no tickets left
```

The **code** is for programs, and never changes. The **message** is for people, and may be reworded at any time. If you send only the message, somebody will write `if "no tickets" in text`, and your next correction of the wording breaks their program.

## Translate, do not pass on

The provider has error codes as well. But they are the answer to **your** request, not to that of the team. Some have to be translated.

```predict
Q: The provider answers 401: our provider key has expired. What do we tell the calling team?
- 401, the same as we got >> They would think *their* key is wrong, replace it, and lose an hour. It is not their problem.
+ 500, "the gateway is set up wrongly" >> Their request was fine. A status says whose turn it is, and here it is ours.
- 200, with an apology in the text >> Then their code stores the apology as if it were an answer.
```

```build
=== task
`GatewayError` has a status, a short code, a message and perhaps `retry_after`.

1. `body()` should return `{"error": {"code": ..., "message": ...}}`.
2. `from_provider(name, fault)` translates a `ProviderFault`:

| `fault.status` | Our status | Our code |
|---|---|---|
| `None` (no reply) | 504 | `provider_timeout` |
| 429 | 503 | `provider_busy`, with its `retry_after` |
| 401, 403 | 500 | `gateway_misconfigured` |
| other 4xx | 400 | `rejected` |
| everything else | 502 | `provider_error` |

3. `can_retry` is true only for `provider_timeout`, `provider_busy` and `provider_error`.
=== starter
from world import ProviderFault

class GatewayError(Exception):
    def __init__(self, status: int, code: str, message: str, retry_after: float | None = None):
        super().__init__(message)
        self.status, self.code, self.message, self.retry_after = status, code, message, retry_after

    def body(self) -> dict:
        return {"error": self.message}

def from_provider(name: str, fault: ProviderFault) -> GatewayError:
    return GatewayError(fault.status, "provider_error", str(fault))

def can_retry(error: GatewayError) -> bool:
    return error.status >= 500
=== lines
return {"error": self.message} :: A message is for people and will be reworded. Programs need something that never changes. Return `{"error": {"code": ..., "message": ...}}`.
GatewayError(fault.status :: This passes the provider's status through. With no reply that is `None`, and a 401 would blame the caller. Go through the cases one by one.
error.status >= 500 :: `gateway_misconfigured` is a 500 too. An expired key stays expired, however often you ask. List the codes that can pass by themselves.
=== check
The body has a code and a message :: GatewayError(404, "unknown_model", "No such model").body() == {"error": {"code": "unknown_model", "message": "No such model"}}
No reply is a 504 :: _t(None) == (504, "provider_timeout")
Busy is a 503 and keeps the waiting time :: _t(429) == (503, "provider_busy") and from_provider("alpha", ProviderFault(429, "", 7)).retry_after == 7
Our bad key is our fault :: _t(401) == _t(403) == (500, "gateway_misconfigured")
Their bad request is theirs :: _t(400) == _t(413) == (400, "rejected")
Everything else is a 502 :: _t(529) == _t(500) == (502, "provider_error")
Only passing trouble is retried :: [can_retry(from_provider("alpha", ProviderFault(s))) for s in (None, 429, 529, 401, 400)] == [True, True, True, False, False]
=== helpers
def _t(status):
    e = from_provider("alpha", ProviderFault(status, "x")); return e.status, e.code
=== hint
An `if` per case, in the order of the task. The last line of the function is the 502. `can_retry`: `error.code in {"provider_timeout", "provider_busy", "provider_error"}`.
=== solution
from world import ProviderFault

class GatewayError(Exception):
    def __init__(self, status: int, code: str, message: str, retry_after: float | None = None):
        super().__init__(message)
        self.status, self.code, self.message, self.retry_after = status, code, message, retry_after

    def body(self) -> dict:
        return {"error": {"code": self.code, "message": self.message}}

def from_provider(name: str, fault: ProviderFault) -> GatewayError:
    if fault.status is None:
        return GatewayError(504, "provider_timeout", f"{name} did not answer in time")
    if fault.status == 429:
        return GatewayError(503, "provider_busy", f"{name} is limiting us", fault.retry_after)
    if fault.status in (401, 403):
        return GatewayError(500, "gateway_misconfigured", f"{name} refuses the gateway's key")
    if 400 <= fault.status < 500:
        return GatewayError(400, "rejected", f"{name} rejected the request: {fault.text}")
    return GatewayError(502, "provider_error", f"{name} failed with {fault.status}")

def can_retry(error: GatewayError) -> bool:
    return error.code in {"provider_timeout", "provider_busy", "provider_error"}
```

## What you have now

One list of everything that can go wrong, in words a caller can act on. Notice what you did **not** pass on: the raw reply of the provider. It can contain account names or parts of a prompt. That belongs in your log.

Now that you can say no properly, look at what comes in.
