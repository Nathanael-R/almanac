---
title: Logs: one line for every request
stage: Run it for real
file: logs.py
gives: Any single request can be found and explained afterwards
prod: This is called a "wide event": you write one line with many fields where you might have written ten short ones. Later you can ask things you hadn't planned for, like "which team was slow on Tuesday between two and three, and on which model?"
deep: observability#What to record on a model span | observability#What not to log
---
"It was slow around two o'clock." You have 80,000 requests a day. Which one do they mean? Without notes you can only shrug.

Many programs write a lot of small sentences: "request received", "calling Alpha", "done". With a hundred requests at the same time they are all mixed up. It is better to have **one line per request**, with many fields, always the same ones. This is called a **wide event**:

```python
import json

lines = [
    {"team": "search", "status": 200, "model": "alpha-large", "ms": 900},
    {"team": "mobile", "status": 200, "model": "beta-large", "ms": 9400},
    {"team": "search", "status": 429, "model": None, "ms": 3},
]
print(json.dumps(lines[1]))
print([l["team"] for l in lines if l["ms"] > 5000])
```

```output
{"team": "mobile", "status": 200, "model": "beta-large", "ms": 9400}
['mobile']
```

Now you can ask questions that you had not thought of before: which team was slow on Tuesday, and with which model? If a field does not apply, it is `None`. It is never missing.

## What must not be in it

Prompts contain names, contracts, and medical questions. Logs are copied to other systems, read by many people, and kept for years. If somebody asks one day for their data to be deleted, you do not want to search through logs. So: numbers and codes yes, **texts never**.

## A log must not break anything

If the disk is full, writing raises an error. If this error gets through, a finished and paid answer is lost, because of a line in the log. So here, exceptionally, you may ignore an exception:

```python
def full_disk(line):
    raise OSError("no space left")

for sink in [full_disk, lambda line: print("stored", line)]:
    try:
        sink("one line")
    except Exception:
        pass
```

```output
stored one line
```

A **sink** is any function that takes a line: one writes to a file, another counts.

```predict
Q: A colleague wants to have the prompts in the log, "only until we have found this bug". What do you suggest?
- All right, for a week >> Such lines have a habit of staying. And the copies are already in three other systems.
+ Store a few of them somewhere else, with few readers and an end date, connected by the request id >> Then deleting them is a single command, and the log stays harmless.
- Never store prompts anywhere >> Without real examples it is hard to improve quality. The place and the time limit are what matters.
```

```build
=== task
`with_logs(door, clock, sinks)`: after each request, give every sink a dictionary with these fields:

- `at` (the start), `id` and `team` (from the headers of the answer), `status`, `code` (of the error)
- `model`, `failed`, `input`, `output`, `cached` (from the body)
- `replayed` (true if the header `x-replayed` is `"true"`), and `ms` as a whole number

What does not apply is `None`. A sink that fails must not harm the request.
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

## What you have now

Any single request can be found and explained afterwards, without a single private word in the log.

A log line explains **one** request. To see how all of them are doing, you need numbers.
