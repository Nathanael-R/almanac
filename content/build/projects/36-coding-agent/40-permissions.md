---
title: May I?
stage: The parts that do the work
file: permissions.py
gives: An agent that asks before it changes anything
prod: Real agent controls like `allowed_tools`, "ask every time", and "always allow" all boil down to this wrapper. Only gate genuinely risky actions: prompt people on every harmless read and they start clicking yes on autopilot, a well-known hazard called [[automation-bias]].
deep: orchestration#Approvals that people really read | ai-ux#Asking for permission well
---
Reading a file cannot break anything; editing code, sending an email, or triggering a payment can. Yet writing *"Always ask the user before editing"* inside a system prompt is not real security: a clever user message or a poisoned README can easily talk a model out of following its own instructions.

Real permission checks live in **code**, sitting directly between the model and any risky tool. Wrap the tool dictionary so harmless reads run straight through while risky actions pause for an explicit `approve(name, args)` check. And when the user says no, return a clear, polite message telling the model not to retry so it asks the user what they want instead.

```build
=== task
Return a new dictionary of tools. Those named in `risky` first call `approve(name, args)`. If refused, return a text that tells the model so, and do not run the tool. The original tools stay untouched.
=== starter
def guard(tools: dict, risky: set[str], approve) -> dict:
    guarded = {}
    for name, fn in tools.items():
        def wrapped(**args):
            return fn(**args)
        guarded[name] = wrapped
    return guarded
=== lines
for name, fn in tools.items() :: A famous trap: all three `wrapped` functions share the **same** variable `fn`, which at the end of the loop is the last tool. So `read_file` would run the tests. Bind the values: `def wrapped(_name=name, _fn=fn, **args)`.
return fn(**args) :: A refusal is not an exception. Say it kindly and usefully: "The user declined. Do not try again, ask what they want instead." Otherwise the model tries the same thing five times.
=== check
Each name runs its own tool :: guard({"a": lambda: "A", "b": lambda: "B"}, set(), None)["a"]() == "A"
Asks for risky ones :: _log(True) == (["edit"], ["edit:x"])
Refused means not run :: _log(False) == (["edit"], [])
Tells the model :: "declined" in guard({"edit": lambda p: "done"}, {"edit"}, lambda n, a: False)["edit"](p="x")
=== helpers
def _log(answer):
    asked, ran = [], []
    t = guard({"edit": lambda p: ran.append("edit:" + p), "read": lambda p: None}, {"edit"}, lambda n, a: asked.append(n) or answer)
    t["edit"](p="x"); t["read"](p="y"); return asked, ran
=== hint
In `wrapped`: `if _name in risky and not approve(_name, args): return "The user declined ..."`.
=== solution
def guard(tools: dict, risky: set[str], approve) -> dict:
    guarded = {}
    for name, fn in tools.items():
        def wrapped(_name=name, _fn=fn, **args):
            if _name in risky and not approve(_name, args):
                return f"The user declined {_name}. Do not try it again. Ask what they would like instead."
            return _fn(**args)
        guarded[name] = wrapped
    return guarded
```
