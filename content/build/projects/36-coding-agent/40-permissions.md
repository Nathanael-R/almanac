---
title: Permissions: ask before risky actions
stage: The parts that do the work
file: permissions.py
gives: An agent that asks before it changes anything
prod: Settings such as `allowed_tools`, "ask every time" and "always allow" work like this wrapper. Only ask about things that could do damage. If you ask about every file it reads, people stop looking and click yes. That's called [[automation-bias]].
deep: orchestration#Approvals that people really read | ai-ux#Asking for permission well
---
Reading a file cannot break anything. Changing one can, and sending a mail cannot be undone. So a person should agree to risky actions. Many people write into the prompt: "Always ask before you change a file." But a prompt is a request, not a lock. A cleverly worded text in a file can persuade the model to forget it.

A real check stands in the **code**, between the model and the tool. The model cannot get past it.

## Wrap the tool

You do not have to change the tools. You put another function around each one, a **wrapper**. It asks first, and then calls the real one:

```python
def careful(fn, approve):
    def wrapped(**args):
        if not approve(args):
            return "The user declined."
        return fn(**args)
    return wrapped

delete = careful(lambda path: f"{path} deleted", lambda args: args["path"] != "important.txt")
print(delete(path="old.txt"))
print(delete(path="important.txt"))
```

```output
old.txt deleted
The user declined.
```

`**args` collects all named arguments in a dictionary, whichever they are.

## A famous trap in Python

If you create such functions in a loop, something surprising happens:

```python
functions = {}
for name in ["read", "edit", "test"]:
    def wrapped():
        return name
    functions[name] = wrapped
print([f() for f in functions.values()])

functions = {}
for name in ["read", "edit", "test"]:
    def wrapped(_name=name):
        return _name
    functions[name] = wrapped
print([f() for f in functions.values()])
```

```output
['test', 'test', 'test']
['read', 'edit', 'test']
```

In the first version, all three functions look at the **same** variable `name`, and after the loop it contains the last value. A default argument solves this, because its value is stored at the moment the function is created. With tools, the trap is not funny: `read_file` would run the tests.

## Say no in a helpful way

A refusal is not an error. Explain it to the model: do not try again, ask what the user would like instead. Otherwise it tries the same thing five times.

```predict
Q: An agent asks for permission for every single action, even for reading a file. What will happen after a few days?
- It is as safe as it can be >> On paper. But people get used to it.
+ People click "yes" without reading >> This is called automation bias. Ask rarely, and only when it matters, so that people really look.
- The agent learns to ask less often >> It does not learn from this at all.
```

```build
=== task
`guard(tools, risky, approve)` returns a new dictionary with wrapped tools.

1. Bind the name and the function to each wrapper with default arguments, `_name=name` and `_fn=fn`.
2. If the tool is in `risky` and `approve(_name, args)` says no, return a sentence with the word "declined" and advice for the model. Do not run the tool.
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

## What you have now

A lock that no prompt can open. Settings such as "always allow" in coding assistants work with a wrapper of this kind.

The agent is now safe. On long tasks it is also expensive, because it carries everything around that it has ever read.
