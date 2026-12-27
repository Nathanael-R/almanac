---
title: Which errors deserve another try?
stage: The parts that do the work
file: calling.py
gives: Short outages that nobody notices
prod: Most official model SDKs already retry temporary errors twice by default. Wrapping an SDK call in your own three-retry loop turns one hiccup into nine requests, so always check what the layer underneath already retries.
deep: model-apis#Errors | model-apis#Rate limits | reliability#Retries
---
Even the biggest AI providers have rough minutes: a sudden traffic spike hits your rate limit, or a backend server hiccups and drops a connection. If your chat client gives up on the very first error, users see a scary failure banner for a blip that would have succeeded two seconds later.

At the same time, blindly retrying every failure only makes things worse: repeating a malformed request or a revoked API key ten times wastes time and fills your logs with noise. The HTTP [[status-code]] draws the line between transient hiccups (`429` or `5xx`), which deserve a polite pause and another try, and permanent mistakes (`400`, `401`, `403`), which you should surface immediately.

```predict
Q: Which of these is worth repeating unchanged?
- 400, bad request >> The same request will be just as bad in a second.
- 401, not signed in >> A wrong key stays wrong. Somebody has to fix it.
+ 429, too many requests >> Wait as long as the `retry-after` header says. 500 and 529 are worth another try too.
```

```build
=== task
Call `send()`. On 429 or any 5xx, wait and try again, up to `tries` calls in total. Wait what the error asks for in `wait`, else 1, 2, 4… seconds. Everything else is raised at once.
=== starter
from fake_api import ApiError

def call(send, sleep, tries: int = 4):
    while True:
        try:
            return send()
        except ApiError:
            pass
=== lines
while True :: With an outage of an hour, this hammers a service that is trying to get up, and keeps your user waiting for ever. Retries need an end.
except ApiError :: All errors look the same here. `error.status` decides: `== 429 or >= 500`. The last failure must be raised, not swallowed, so the caller can tell the person.
pass :: No waiting at all. Doubling the pause each time is [[backoff|exponential backoff]]. `sleep` is handed in, so tests do not really wait.
=== check
Recovers :: _go([529, 500, "ok"]) == ("ok", [1, 2])
Listens to the server :: _go([(429, 7), "ok"]) == ("ok", [7])
Does not repeat a bad request :: _go([400, "ok"]) == (400, [])
Gives up :: _go([500] * 9) == (500, [1, 2, 4]) :: Four calls have three pauses between them.
=== helpers
def _go(script):
    waits, it = [], iter(script)
    def send():
        x = next(it)
        if x == "ok": return x
        raise ApiError(*(x if isinstance(x, tuple) else (x,)))
    try: return call(send, waits.append), waits
    except ApiError as e: return e.status, waits
=== hint
`for n in range(tries)`, `except ApiError as e`, `if not (e.status == 429 or e.status >= 500) or n == tries - 1: raise`, then `sleep(e.wait or 2 ** n)`.
=== solution
from fake_api import ApiError

def call(send, sleep, tries: int = 4):
    for n in range(tries):
        try:
            return send()
        except ApiError as e:
            temporary = e.status == 429 or e.status >= 500
            if not temporary or n == tries - 1:
                raise
            sleep(e.wait or 2 ** n)
```
