---
title: A task list that keeps the agent on course
stage: The parts that do the work
file: tasklist.py
gives: An agent that does not stop at step three of five
prod: Most coding agents show you a checklist like this. It reminds the model what it's meant to be doing after dozens of steps, and you can see how far it has got.
deep: agent-loop#Planning | harness#A list, and a check at the end
---
An agent has a task with five parts. After forty steps, the task is far up in the conversation, buried under results. It has finished three parts, and reports proudly: "Done!" It does not lie. It has lost sight of the rest.

You know what helps: a list. The agent writes one at the beginning, and updates it after each part. So the open points appear again and again at the **end** of the conversation, where the model pays most attention.

```python
MARKS = {"open": "[ ]", "doing": "[>]", "done": "[x]"}
items = [("get the numbers", "done"), ("write the report", "doing"), ("check it", "open")]
print("\n".join(f"{MARKS[state]} {text}" for text, state in items))
print("left:", [text for text, state in items if state != "done"])
```

```output
[x] get the numbers
[>] write the report
[ ] check it
left: ['write the report', 'check it']
```

## Rules, because lists can be cheated

A list only helps if it is honest. Models find the same shortcuts as people, so three rules are checked in code:

1. Only the states `open`, `doing` and `done` exist.
2. Only **one** task can be `doing`. If everything is in progress, the list says nothing.
3. An unfinished task must not **disappear**. The easiest way to finish a list is to delete what is difficult.

For the third rule, compare the new list with what was open before:

```python
left = ["write the report", "check it"]
new = [("write the report", "done")]
gone = [text for text in left if text not in [t for t, _ in new]]
print("missing:", gone)
```

```output
missing: ['check it']
```

## First check everything, then change something

If a new list breaks a rule, the old one must stay as it was. So check everything first, and only store the new one in the very last line.

```predict
Q: Halfway through, the agent finds out that a task is no longer necessary. The rule does not let it delete the task. Is the rule too strict?
- Yes, it should be allowed to delete it >> Then it could also delete all the difficult ones, and nobody would see the difference.
+ No. It can mark the task as done and say in its answer why it was not needed >> The decision is visible then, and a person can disagree.
- Yes, lists only get in the way >> Without a list, it would have forgotten the last two parts.
```

```build
=== task
Two rules are missing in `put`:

1. Raise a `ValueError` if more than one item is `doing`.
2. Raise a `ValueError` if a task from `self.left()` is missing in the new list, and name it.

Both checks come before `self.items = new`.
=== starter
class Tasks:
    MARKS = {"open": "[ ]", "doing": "[>]", "done": "[x]"}

    def __init__(self):
        self.items = []

    def left(self) -> list[str]:
        return [text for text, state in self.items if state != "done"]

    def put(self, items: list) -> str:
        new = [(text, state) for text, state in items]
        for text, state in new:
            if state not in self.MARKS:
                raise ValueError(f"{state!r} is no state. Use {', '.join(self.MARKS)}.")
        if False:
            raise ValueError("Only one task can be doing")
        self.items = new
        return self.show()

    def show(self) -> str:
        return "\n".join(f"{self.MARKS[state]} {text}" for text, state in self.items)
=== lines
raise ValueError("Only one task can be doing") :: The easiest way to finish a list is to delete what is hard. Agents discover this too.
if False: :: Everything is "in progress" at once. The list no longer says anything.
=== check
Shows the state :: _t([["a", "done"], ["b", "doing"], ["c", "open"]]).show() == "[x] a\n[>] b\n[ ] c"
Knows what is left :: _t([["a", "done"], ["b", "doing"], ["c", "open"]]).left() == ["b", "c"]
One thing at a time :: "one" in _why([["a", "doing"], ["b", "doing"]])
Nothing disappears :: "b" in _why([["a", "done"]], [["a", "doing"], ["b", "open"]])
Finished things may go :: _why([["b", "doing"]], [["a", "done"], ["b", "open"]]) == ""
A refused list changes nothing :: _kept() == ["a"]
=== helpers
def _t(items): t = Tasks(); t.put(items); return t
def _why(items, first=()):
    t = _t([list(i) for i in first])
    try: t.put(items)
    except ValueError as e: return str(e)
    return ""
def _kept():
    t = _t([["a", "open"]])
    try: t.put([["a", "flying"]])
    except ValueError: pass
    return t.left()
=== hint
Check everything on `new` first. Assign `self.items = new` in the last line.
=== solution
class Tasks:
    MARKS = {"open": "[ ]", "doing": "[>]", "done": "[x]"}

    def __init__(self):
        self.items = []

    def left(self) -> list[str]:
        return [text for text, state in self.items if state != "done"]

    def put(self, items: list) -> str:
        new = [(text, state) for text, state in items]
        for text, state in new:
            if state not in self.MARKS:
                raise ValueError(f"{state!r} is no state. Use {', '.join(self.MARKS)}.")
        if sum(state == "doing" for _, state in new) > 1:
            raise ValueError("Only one task can be doing")
        gone = [text for text in self.left() if text not in [t for t, _ in new]]
        if gone:
            raise ValueError(f"Still open, do not drop: {', '.join(gone)}")
        self.items = new
        return self.show()

    def show(self) -> str:
        return "\n".join(f"{self.MARKS[state]} {text}" for text, state in self.items)
```

## What you have now

A plan that cannot quietly get shorter. You see such lists in most coding assistants. They are for the model, and just as much for you, because you can see how far it is.

And if you see that it is going the wrong way?
