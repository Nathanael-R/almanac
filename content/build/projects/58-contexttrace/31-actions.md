---
title: Let it act, once, with permission
stage: Give it hands
file: actions.py
node: agent
gives: An agent can change things without surprises or duplicates
prod: Any write tool that touches money, emails, or production records needs a human confirmation step (or strict policy ceiling), an immutable audit row, and an idempotency key. Without idempotency keys, a single network retry after a timeout double-refunds a customer or fires duplicate emails.
deep: tool-use#Making writes safe | orchestration#Approvals that people really read | ai-ux#Asking for permission well | multimodal#Images can carry instructions
---
Until now a mistake was a wrong sentence. Next, the agent files a leave request. The request goes out, the reply is lost, the agent tries again, and Bayo has asked for two holidays. You solved this in step 1 for uploads. For actions the tool is an [[idempotency-key]], and in front of it stands a person: [[human-in-the-loop]].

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

```build
=== task
Finish `approve` and `run`. The approval holds for **exactly the arguments that were shown**. If they differ, raise `PermissionError`. `run` raises `PermissionError` without approval, performs the action once, and returns the **stored result** on every repeat.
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

```work Noor, legal
"There's a [[human-in-the-loop]], so we're covered?"
- "Yes, a person confirms everything." >> If they confirm 200 a day, they stop reading by Tuesday. That is [[automation-bias|approval fatigue]].
+ "Only if they really read it. So we ask for the few risky actions, show exactly what will happen, and log who approved." >> A control that works on people, not only on paper.
- "No, the AI decides." >> Then who is responsible for the outcome? Noor will want a name.
```
