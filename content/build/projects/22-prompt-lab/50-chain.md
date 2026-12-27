---
title: One job per prompt
stage: The parts that do the work
file: chain.py
gives: Small prompts in a row, with a check after each
prod: This is **prompt chaining**, and the check between two steps is a **gate**. When something goes wrong, the log shows you which step did it. With one huge prompt, all you know is that the answer was bad.
deep: prompting#Chains: one job per prompt | orchestration
---
"Read the message, find the order number, look up the rule, write a friendly reply in French" is four jobs. One prompt does all of them half well. Four prompts do each one well, and between them you can check the result with ordinary code.

```build
=== task
`steps` is a list of `(name, do, ok)`. Run `do(value)`, and test the result with `ok(result)`. If it is not ok, try that step again, up to `retries` more times. If it still fails, stop. The result of one step is the value of the next. Return `{"value", "failed", "log"}`: the last good value, the name of the failed step or `None`, and `(name, try number, ok?)` for every try.
=== starter
def run_chain(steps: list, value, retries: int = 1) -> dict:
    log = []
    for name, do, ok in steps:
        for attempt in range(1, retries + 2):
            result = value = do(value)
            good = bool(ok(result))
            log.append((name, attempt, good))
            if good:
                value = result
                break
    return {"value": value, "failed": None, "log": log}
=== lines
result = value = do(value) :: A bad result becomes the input of the next try. Mistakes pile up.
break :: The chain walks on after a failed step. The last step then writes a friendly letter about an order number that does not exist.
=== check
Hands results on :: run_chain([("a", lambda v: v + 1, _any), ("b", lambda v: v * 10, _any)], 1)["value"] == 20
Tries a step again :: run_chain([("a", _second_time(), lambda r: r == "good")], "x") == {"value": "good", "failed": None, "log": [("a", 1, False), ("a", 2, True)]}
Stops at the gate :: run_chain([("a", lambda v: "bad", lambda r: False), ("b", _never, _any)], "start")["failed"] == "a"
Keeps the last good value :: run_chain([("a", lambda v: v + "1", _any), ("b", lambda v: "junk", lambda r: False)], "x")["value"] == "x1"
A retry starts from the same input :: _inputs() == ["x", "x"]
=== helpers
def _any(r): return True
def _never(v): raise AssertionError("ran after a failed step")
def _second_time():
    n = []
    def do(v): n.append(1); return "good" if len(n) > 1 else "bad"
    return do
def _inputs():
    seen = []; run_chain([("a", lambda v: (seen.append(v), v + "!")[1], lambda r: False)], "x"); return seen
=== hint
Python's `for … else` helps: the `else` part runs only when the loop was not left with `break`.
=== solution
def run_chain(steps: list, value, retries: int = 1) -> dict:
    log = []
    for name, do, ok in steps:
        for attempt in range(1, retries + 2):
            result = do(value)
            good = bool(ok(result))
            log.append((name, attempt, good))
            if good:
                value = result
                break
        else:
            return {"value": value, "failed": name, "log": log}
    return {"value": value, "failed": None, "log": log}
```

```play Follow one message through the chain
look :: Take the order number out of the message and see where the chain stops.
text message = Order 4417: the handle broke on day one :: Message
===
import re, view
from chain import run_chain
r = run_chain([("Find the order", lambda m: {"text": m, "order": (re.findall(r"\d{4}", m) or [None])[0]}, lambda r: r["order"]),
 ("Find the rule", lambda d: {**d, "rule": "Broken in 30 days: send a new one"}, lambda r: r["rule"]),
 ("Write the reply", lambda d: f"We are sorry about order {d['order']}. A new one is on its way to you.", lambda r: len(r) < 200)], message)
view.table(["Step", "Try", "Passed its check"], [[a, b, "yes" if c else "no"] for a, b, c in r["log"]])
view.message("Result", r["value"] if not r["failed"] else f"Stopped at: {r['failed']}. A person looks at it.", "bad" if r["failed"] else "good")
```
