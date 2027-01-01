---
title: A canary release: five percent first
stage: Fit for a server
file: canarysplit.py
gives: A fair split of the users, and a judge for the numbers
prod: The name comes from the canaries miners took underground, because the birds reacted to gas first. Here, a few users get the new version for some minutes before everyone else does.
deep: deployment#Canary, with numbers | maths-you-use
---
Miners used to take a canary underground, because it reacted to gas before people did. In a [[canary]] release, a few users get the new version first. If something is wrong, 5% are affected, and not everybody.

Two questions have to be answered: who gets it, and when is it worse?

## Who gets it?

You could throw a dice for each request. Then the same person sees the new version, then the old one, then the new one, and a button comes and goes. The choice must be random, but always the same for one person. A [[hash]] can do this:

```python
import hashlib

def place(user):
    return int(hashlib.sha256(user.encode()).hexdigest(), 16) % 100

for user in ["ada", "bayo", "chen", "ada"]:
    print(user, place(user), "| in the first 25%:", place(user) < 25)
```

```output
ada 97 | in the first 25%: False
bayo 55 | in the first 25%: False
chen 18 | in the first 25%: True
ada 97 | in the first 25%: False
```

Everybody gets a fixed place from 0 to 99. At 5%, it is the turn of those with places below 5. At 25%, those below 25, and the first ones are still among them. Nobody has to go back.

## Is it worse?

The old version has 0.5% errors. The new one has had 30 requests and 2 errors, almost 7%. Terrible? Two errors can be chance. With little data you know nothing yet.

So `judge` calculates how unusual the difference would be if it were only luck. This number is called `z`. Around 1 is normal, and above 3 hardly ever happens by chance:

```python
import math

def z(old_n, old_errors, new_n, new_errors):
    both = (old_errors + new_errors) / (old_n + new_n)
    spread = math.sqrt(both * (1 - both) * (1 / old_n + 1 / new_n))
    return round((new_errors / new_n - old_errors / old_n) / spread, 1)

print("3 errors in 400: ", z(5000, 25, 400, 3))
print("16 errors in 400:", z(5000, 25, 400, 16))
```

```output
3 errors in 400:  0.7
16 errors in 400: 7.8
```

You do not have to remember the formula, only what it is for: the difference, divided by what chance would do.

```predict
Q: After five minutes, the new version has had 30 requests and no error at all. What should the judge say?
- "go on", everything is perfect >> With 0.5% errors, you would not expect any in 30 requests. That says nothing.
+ "wait" >> No bad news is not good news, if hardly anybody has looked.
- "roll back", to be on the safe side >> Then no version would ever get through.
```

```build
=== task
1. `version_for` throws a dice each time. Calculate the place of the user from the hash of their name, as above.
2. `judge` says `"go on"` with too little data. It has to say `"wait"`.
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

## What you have now

A fair and stable division of the users, and a judge who does not panic at two errors and does not cheer at none. In the experiment, you can get a feeling for when something is bad, and when it is bad luck.

These are the tools. In the second stage, your service goes out.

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
