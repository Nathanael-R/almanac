---
title: Decide how it fails
stage: One door
file: errors.py
gives: One list of everything that can go wrong, in words a caller can act on
prod: Read a gateway's error codes before its features. `402`, `429` and `503` need three different reactions, and the calling team writes its code against yours. Once published, a code is a promise: people build alerts on it.
deep: reliability#Assume failure | model-apis
---
Five teams at your company call models. Each has its own keys, its own retry code and its own surprise on the invoice. You are building the one service they will all go through: an [[llm-gateway]].

Most people start with the happy path. Start with failure, because every other file will need it. Two providers fail in different ways, and a caller only has three possible reactions:

| The caller should | Our status | Example |
|---|---|---|
| fix the request | 400, 401, 404 | the text is too long |
| wait, then try again | 429, 503, 504 | the provider is overloaded |
| call us | 500, 502 | **our** key has expired |

```predict
Q: The provider answers 401: our provider key has expired. What do we tell the calling team?
- 401, the same as we got >> They would think *their* key is wrong, replace it, and lose an hour. It is not their problem.
+ 500, "the gateway is set up wrongly" >> Their request was fine. A [[status-code]] says whose turn it is, and here it is ours.
- 200, with an apology in the text >> Then their code stores the apology as if it were an answer.
```

```build
=== task
`GatewayError` carries a status, a short code, a message and perhaps `retry_after`. `from_provider` translates a `ProviderFault` into one: no reply → 504 `provider_timeout`; 429 → 503 `provider_busy` with its `retry_after`; 401 or 403 → 500 `gateway_misconfigured`; other 4xx → 400 `rejected`; the rest → 502 `provider_error`. `can_retry` is true only for the three that may pass by themselves.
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

Notice what you did **not** pass on: the provider's raw reply. It can contain account names, internal addresses and parts of the prompt. Those belong in your logs, not in another team's error page.
