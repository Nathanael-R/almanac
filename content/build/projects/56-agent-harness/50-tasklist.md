---
title: A list that keeps it on course
stage: The parts that do the work
file: tasklist.py
gives: An agent that does not stop at step three of five
prod: You see such lists in most coding agents. They are as useful to the person watching as to the model: one glance tells you what it is doing and what is left.
deep: agent-loop#Planning | harness#A list, and a check at the end
---
After forty steps, the first request is far away, and agents declare victory early. A written list brings the goal back to the end of the context, where it gets attention.

A few rules keep the list honest, and code can check them.

```build
=== task
`put(items)` replaces the list with `[text, state]` pairs. States are `open`, `doing`, `done`. Raise `ValueError` for another state, for more than one `doing`, and if **an unfinished task has disappeared** from the list. A failed `put` changes nothing. `left()` returns the texts not yet done. `show()` gives one line each: `[ ]`, `[>]` or `[x]`, then the text.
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
