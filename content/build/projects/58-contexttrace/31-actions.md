---
title: Actions: once, and only with permission
stage: Give it hands
file: actions.py
node: agent
gives: An agent can change things without surprises or duplicates
prod: If a tool can move money, send email or change production records, have a person confirm it, and write down what happened. Give each action an idempotency key as well. Without one, a retry after a timeout can refund the same customer twice.
deep: tool-use#Making writes safe | orchestration#Approvals that people really read | ai-ux#Asking for permission well | multimodal#Images can carry instructions
---
"Please apply for leave for me, from 3 to 7 March." Your agent sends the request. On the way back, the reply gets lost. The agent does not know that it worked, and tries again. Now Bayo has asked for two holidays.

You have seen this problem in the very first lesson, with the upload on the train. There, the content was the fingerprint. An action needs a name for its **intention**, such as `leave-bayo-3-7-march`. It is called an [[idempotency-key]]:

```python
done = {}

def run(key):
    if key not in done:
        done[key] = f"request {len(done) + 1}"
    return done[key]

print(run("leave-bayo-3-7-march"), "|", run("leave-bayo-3-7-march"))
print(run("try-1"), "|", run("try-2"))
```

```output
request 1 | request 1
request 2 | request 3
```

In the first line, the second attempt gets the **stored** result, and nothing happens again. A new name for each attempt, as in the second line, protects against nothing.

## Propose, approve, run

An action that cannot be undone should be confirmed by a person ([[human-in-the-loop]]). So there are three steps: the model proposes, a person approves, and your code runs it.

Between approving and running, time passes. What if the content changes in between? You approve "50 dollars to Ada", and "5,000 dollars to Eve" is carried out. So the approval is only valid for **exactly what the person has seen**:

```python
proposed = {"to": "Ada", "dollars": 50}
shown = {"to": "Ada", "dollars": 50}
print("same:", shown == proposed)
proposed["dollars"] = 5000
print("same:", shown == proposed)
```

```output
same: True
same: False
```

```predict
Q: Every action needs an approval, and one person confirms 200 of them a day. How safe is that?
- Very safe, since a person checks everything >> For the first ten, perhaps.
+ Not very: after a short time, people click "yes" without reading >> Ask only for the few risky actions, and show clearly what will happen. Then people really look.
- As safe as with no approval >> A little safer. But the effort is much larger than the benefit.
```

```build
=== task
1. `approve(key, person, shown)` raises a `PermissionError` if `shown` is not the same as the proposed arguments.
2. `run(key)` raises a `PermissionError` if nobody has approved.
3. `run` performs the action only the first time, stores the result, and returns the stored one afterwards.
=== starter
class Actions:
    def __init__(self, perform):
        self.perform, self.items = perform, {}

    def propose(self, key: str, kind: str, args: dict) -> dict:
        item = self.items.setdefault(key, {"kind": kind, "args": dict(args), "by": None, "result": None})
        return item

    def approve(self, key: str, person: str, shown: dict) -> None:
        self.items[key]["by"] = person

    def run(self, key: str):
        item = self.items[key]
        return self.perform(item["kind"], item["args"])
=== lines
def propose :: The model proposes, code disposes. Proposing changes nothing in the world, so it is always safe.
self.items.setdefault :: The first proposal under a key wins. The key names the *intention* ("Bayo's leave, 3 to 7 March"), so a second try finds the first. A random key for each try would protect nothing.
self.items[key]["by"] = person :: You approve "$50 to Ada", and between your click and the action it becomes "$5,000 to Eve". So the approval must hold what the person **saw**. This gap is known as "time of check to time of use".
return self.perform :: Runs each time it is called. Keep the result, and return it to anyone who asks again. Payment providers work the same way, with a header called `Idempotency-Key`. Between doing and noting it, a crash is still possible, so pass your key on to them too.
=== check
Needs approval :: _try(lambda a: a.run("k")) == "PermissionError"
Runs after approval :: _ok()[0] == "done 1"
A repeat gives the same result, once :: _ok() == ("done 1", "done 1", 1) :: Store the result in the item, and return it if it is there.
Approving something else is refused :: _try(lambda a: a.approve("k", "ada", {"days": 50})) == "PermissionError" :: Compare `shown` with `item["args"]`.
A changed argument after approval changes nothing :: _changed() == {"days": 5}
=== helpers
def _new():
    sent = []
    a = Actions(lambda kind, args: (sent.append(dict(args)), f"done {len(sent)}")[1])
    a.propose("k", "leave", {"days": 5})
    return a, sent
def _try(f):
    a, _ = _new()
    try:
        f(a); return "nothing raised"
    except Exception as e:
        return type(e).__name__
def _ok():
    a, sent = _new()
    a.approve("k", "ada", {"days": 5})
    return a.run("k"), a.run("k"), len(sent)
def _changed():
    a, sent = _new()
    a.approve("k", "ada", {"days": 5})
    a.propose("k", "leave", {"days": 50})
    a.run("k")
    return sent[0]
=== hint
`if shown != item["args"]: raise PermissionError(...)`. In `run`: no `by` means raise, no `result` means perform and store, then return the result.
=== solution
class Actions:
    def __init__(self, perform):
        self.perform, self.items = perform, {}

    def propose(self, key: str, kind: str, args: dict) -> dict:
        item = self.items.setdefault(key, {"kind": kind, "args": dict(args), "by": None, "result": None})
        return item

    def approve(self, key: str, person: str, shown: dict) -> None:
        item = self.items[key]
        if shown != item["args"]:
            raise PermissionError("The action changed after it was shown. Ask again.")
        item["by"] = person

    def run(self, key: str):
        item = self.items[key]
        if not item["by"]:
            raise PermissionError("Nobody approved this action")
        if item["result"] is None:
            item["result"] = self.perform(item["kind"], item["args"])
        return item["result"]
```

## What you have now

An agent that may change something without surprises. In the experiment, let the reply get lost several times, with and without a key.

With this, the eighth stage is complete, and so are the functions of ContextTrace. What remains is a question that never ends: how do you change a system that people are using?

```play The reply gets lost
look :: The work was done, only the reply got lost. What does the second try do?
check key = off :: Send an idempotency key
pick tries = 2:Twice, 1:Once, 4:Four times :: The agent tries
===
from actions import Actions
import view
sent = []
a = Actions(lambda kind, args: (sent.append(args), f"request {len(sent)}")[1])
for n in range(tries):
    try:
        k = "leave-bayo-3-7-march" if key else f"try-{n}"
        p = a.propose(k, "leave", {"who": "Bayo", "days": 5})
        a.approve(k, "manager", p["args"])
        r = a.run(k)
        view.message(f"Try {n + 1}", str(r) + ("  (reply lost)" if n + 1 < tries else ""))
    except Exception as e:
        view.message(f"Try {n + 1}", f"{type(e).__name__}: {e}", "bad")
view.figures([("Leave requests filed", len(sent), "good" if len(sent) == 1 else "bad")])
```

```work Noor, legal
"There's a [[human-in-the-loop]], so we're covered?"
- "Yes, a person confirms everything." >> If they confirm 200 a day, they stop reading by Tuesday. That is [[automation-bias|approval fatigue]].
+ "Only if they really read it. So we ask for the few risky actions, show exactly what will happen, and log who approved." >> A control that works on people, not only on paper.
- "No, the AI decides." >> Then who is responsible for the outcome? Noor will want a name.
```
