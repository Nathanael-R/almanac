---
title: One line for every request
stage: Run it for real
file: logs.py
gives: Any single request can be found and explained afterwards
prod: This is called a "wide event": you write one line with many fields where you might have written ten short ones. Later you can ask things you hadn't planned for, like "which team was slow on Tuesday between two and three, and on which model?"
deep: observability#What to record on a model span | observability#What not to log
---
"It was slow around two." With 80,000 requests a day you need to find **theirs**. So each request leaves one line, as JSON, always with the same fields.

Just as important is what the line must **not** contain. Prompts hold names, contracts and medical questions. Logs are copied to other systems, read by many people and kept for years. The day somebody asks for their data to be deleted, you do not want to search the logs.

```build
=== task
`with_logs` wraps the door. After each request it calls every function in `sinks` with a dictionary: `at`, `id`, `team`, `status`, `code`, `model`, `failed`, `input`, `output`, `cached`, `replayed`, `ms` (whole number). A field that does not apply is `None`. Never the text of a question or answer. A sink that breaks must not break the request.
=== starter
def with_logs(door, clock, sinks):
    def layer(headers: dict, raw) -> tuple[int, dict, dict]:
        start = clock()
        status, head, body = door(headers, raw)
        line = {"at": start, "status": status, "request": raw, "reply": body}
        for sink in sinks:
            sink(line)
        return status, head, body
    return layer
=== lines
"request": raw, "reply": body :: Here is every prompt and every answer, in clear text, in the logs. It happens easily, usually while looking for a bug at night, and then it stays.
sink(line) :: If the disk is full this raises, and a finished, paid answer is lost because of a log line. Logging must never be the reason something fails.
=== check
The useful fields are there :: _line()["team"] == "search" and _line()["model"] == "m1" and _line()["ms"] == 1500 and _line()["input"] == 3
An error has its code :: _line(429)["code"] == "slow_down" and _line(429)["model"] is None
Always the same fields :: set(_line()) == set(_line(429)) == {"at", "id", "team", "status", "code", "model", "failed", "input", "output", "cached", "replayed", "ms"}
No text from people :: "secret" not in str(_line()) and "answer" not in str(_line())
A broken sink hurts nobody :: _broken() == (200, 1)
=== helpers
from world import Clock
def _door(status, c):
    def door(h, raw):
        c.sleep(1.5); head = {"x-request-id": "r1", "x-team": "search"}
        if status == 200: return 200, head, {"text": "the answer", "model": "m1", "usage": {"input": 3, "output": 2}, "cached": False, "failed": []}
        return status, head, {"error": {"code": "slow_down", "message": "x"}}
    return door
def _line(status=200):
    c, got = Clock(0.0), []; with_logs(_door(status, c), c, [got.append])({}, {"messages": "secret"}); return got[0]
def _broken():
    c, got = Clock(0.0), []
    def bad(line): raise OSError("disk full")
    r = with_logs(_door(200, c), c, [bad, got.append])({}, {}); return r[0], len(got)
=== hint
Use `.get` everywhere: `body.get("model")`, `(body.get("usage") or {}).get("input")`, `(body.get("error") or {}).get("code")`. `replayed` comes from the header `x-replayed`.
=== solution
def with_logs(door, clock, sinks):
    def layer(headers: dict, raw) -> tuple[int, dict, dict]:
        start = clock()
        status, head, body = door(headers, raw)
        usage, error = body.get("usage") or {}, body.get("error") or {}
        line = {
            "at": start, "id": head.get("x-request-id"), "team": head.get("x-team"),
            "status": status, "code": error.get("code"),
            "model": body.get("model"), "failed": body.get("failed"),
            "input": usage.get("input"), "output": usage.get("output"),
            "cached": body.get("cached"), "replayed": head.get("x-replayed") == "true",
            "ms": round((clock() - start) * 1000),
        }
        for sink in sinks:
            try:
                sink(line)
            except Exception:
                pass
        return status, head, body
    return layer
```

**But we need the prompts to improve quality!** True. Store them somewhere else: with an owner, a short lifetime, and access for few people. Link the two with the request id. Then deleting them is one command.
