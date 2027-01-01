---
title: Prompt chaining: one job per prompt
stage: The parts that do the work
file: chain.py
gives: Small prompts in a row, with a check after each
prod: This is **prompt chaining**, and the check between two steps is a **gate**. When something goes wrong, the log shows you which step did it. With one huge prompt, all you know is that the answer was bad.
deep: prompting#Chains: one job per prompt | orchestration
---
"Read the message, find the order number, look up the rule, and write a friendly reply in French." That is four jobs in one prompt. The model does all of them half well, and if the result is bad, you do not know which part failed.

Split it up. Each step gets its own small prompt, and the result of one is the input of the next. This is **prompt chaining**.

## A gate after each step

The great advantage lies between the steps. There, ordinary code can check the result: is this really an order number? Such a check is called a **gate**. If it fails, try the step once more. If it fails again, stop. Otherwise the last step writes a friendly letter about an order that does not exist.

A step here is a tuple of three things, its name, the function that does the work, and the function that checks it:

```python
steps = [
    ("find number", lambda text: "".join(c for c in text if c.isdigit()), lambda r: len(r) == 4),
    ("write reply", lambda number: f"We are looking into order {number}.", lambda r: len(r) < 80),
]
value = "Where is order 1042?"
for name, do, ok in steps:
    value = do(value)
    print(name, "|", value, "|", ok(value))
```

```output
find number | 1042 | True
write reply | We are looking into order 1042. | True
```

## Python's `for ... else`

You need to know whether a loop ended because a try succeeded or because there were no tries left. Python has a rare but fitting tool. The `else` after a `for` runs only if the loop was **not** left with `break`:

```python
for tries in [["bad", "good"], ["bad", "bad"]]:
    for result in tries:
        if result == "good":
            print("success")
            break
    else:
        print("no try worked")
```

```output
success
no try worked
```

```predict
Q: A step returns a bad result and is tried again. What should the second try get as its input?
- The bad result, so that the model can improve it >> Then the step works on something broken, and mistakes pile up.
+ The same input as the first try >> The step has to do its job again, from the last value that was good.
- The very first message of the chain >> The earlier steps succeeded. Their work should not be lost.
```

```build
=== task
`run_chain(steps, value, retries)` returns the last good value, the name of the failed step (or `None`), and a log of every try. Two things are wrong:

1. A bad result must not replace `value`. Only a good one may. (The line that does this after a good check is there already.)
2. If no try of a step succeeded, stop, and return the value, the name of the step and the log.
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

## What you have now

A chain that never builds on a bad result, and a log that shows which step failed. This is easier to repair than any giant prompt.

You decided on the steps in advance. That works if you know them. Sometimes the next step depends on what the last one found, and then the model has to choose for itself.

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
