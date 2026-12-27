---
title: Five percent first
stage: Fit for a server
file: canarysplit.py
gives: A fair split of the users, and a judge for the numbers
prod: The name comes from the canaries miners took underground, because the birds reacted to gas first. Here, a few users get the new version for some minutes before everyone else does.
deep: deployment#Canary, with numbers | maths-you-use
---
Tests only find what somebody thought of. Real users do the rest. So a [[canary]] release sends 5% of them to the new version and compares.

**Who gets the new one?** Not a coin toss for every request, or somebody sees a button that comes and goes. Use a [[hash]] of the user's name: it looks random, but the same user always gets the same answer. And when you go from 5% to 25%, the first 5% stay in.

**When is it worse?** 2 errors in 30 requests look terrible and mean nothing. So first ask whether there is enough data, and then how far the difference is from pure luck. `z` counts that distance. Above 3, luck is no longer a sensible explanation.

```build
=== task
`version_for(user, percent)` returns `"new"` or `"old"`, always the same for a user. `judge(old, new, least=150)` gets `{"n", "errors"}` for both and returns `"wait"`, `"go on"` or `"roll back"`. Clearly bad (at least 10 errors and `z > 3`) does not have to wait for `least`.
=== starter
import hashlib
import math
import random

def version_for(user: str, percent: int) -> str:
    place = random.randrange(100)
    return "new" if place < percent else "old"

def judge(old: dict, new: dict, least: int = 150) -> str:
    if not old["n"] or not new["n"]:
        return "wait"
    both = (old["errors"] + new["errors"]) / (old["n"] + new["n"])
    spread = math.sqrt(both * (1 - both) * (1 / old["n"] + 1 / new["n"]))
    z = (new["errors"] / new["n"] - old["errors"] / old["n"]) / spread if spread else 0
    if z > 3 and (new["errors"] >= 10 or new["n"] >= least):
        return "roll back"
    if new["n"] < least:
        return "go on"
    return "go on"
=== lines
place = random.randrange(100) :: Each request is a new coin toss, so people jump back and forth between two versions.
if new["n"] < least: :: Too little data is not good news. It is no news.
=== check
The same user stays :: len({version_for("ada", 50) for _ in range(20)}) == 1 :: use a hash of the user
About the right share :: 30 <= sum(version_for(f"u{i}", 5) == "new" for i in range(1000)) <= 70
Nobody leaves when it grows :: all(version_for(f"u{i}", 25) == "new" for i in range(500) if version_for(f"u{i}", 5) == "new")
Nobody and everybody :: version_for("ada", 0) == "old" and version_for("ada", 100) == "new"
Too little to say :: judge({"n": 5000, "errors": 25}, {"n": 30, "errors": 2}) == "wait"
A bad one goes back :: judge({"n": 5000, "errors": 25}, {"n": 400, "errors": 16}) == "roll back"
A normal one goes on :: judge({"n": 5000, "errors": 25}, {"n": 400, "errors": 3}) == "go on"
A terrible one goes back at once :: judge({"n": 900, "errors": 5}, {"n": 40, "errors": 20}) == "roll back"
=== helpers

=== hint
Use `hashlib.sha256(user.encode())`, and return `"wait"` while `new["n"] < least`.
=== solution
import hashlib
import math
import random

def version_for(user: str, percent: int) -> str:
    place = int(hashlib.sha256(user.encode()).hexdigest(), 16) % 100
    return "new" if place < percent else "old"

def judge(old: dict, new: dict, least: int = 150) -> str:
    if not old["n"] or not new["n"]:
        return "wait"
    both = (old["errors"] + new["errors"]) / (old["n"] + new["n"])
    spread = math.sqrt(both * (1 - both) * (1 / old["n"] + 1 / new["n"]))
    z = (new["errors"] / new["n"] - old["errors"] / old["n"]) / spread if spread else 0
    if z > 3 and (new["errors"] >= 10 or new["n"] >= least):
        return "roll back"
    if new["n"] < least:
        return "wait"
    return "go on"
```

```play Bad, or bad luck?
pick n = 30:30, 200:200, 1000:1,000 :: Requests to the new version
range errors = 0 60 1 3 :: Errors in the new version
look :: The old version has 0.5% errors. Set 30 requests with 3 errors, then 1,000 requests with the same 3.
===
import view
from canarysplit import judge
errors = min(errors, n)
v = judge({"n": 10_000, "errors": 50}, {"n": n, "errors": errors})
view.bars([("Old version", .005, "0.5%"), ("New version", errors / n, f"{errors / n:.1%}", "bad" if v == "roll back" else "")], "Requests that failed", top=max(.05, errors / n))
view.say({"wait": "Wait. Too few requests to say anything.", "go on": "Go on. No sign that it is worse.", "roll back": "Roll back. This is not luck."}[v], {"roll back": "bad", "go on": "good"}.get(v, ""))
```
