---
title: Show people what will change
stage: The working program
file: diffview.py
gives: A change that a person can judge in ten seconds
prod: The format is the [[patch]] format of git, so every developer reads it without thinking. An agent that says "I fixed it" asks for trust. A diff asks for a decision.
deep: coding-agents | ai-ux
---
Before anything is written, a person looks. They will not read whole files. Show the changed lines with a little around them, `-` for the old and `+` for the new.

And one more thing deserves attention: a change to the **tests**. The easiest way to make a failing test pass is to change the test.

```build
=== task
`show_diff(before, after)` returns a unified diff of all changed files, sorted by path, with three lines of context; `""` when nothing changed. `warnings(before, after)` returns a sentence for every changed or removed file under `tests/`, and for every file that lost more than half of its lines.
=== starter
import difflib

def show_diff(before: dict[str, str], after: dict[str, str]) -> str:
    out = []
    for path in sorted(set(before) | set(after)):
        old, new = before.get(path, ""), after.get(path, "")
        if False:
            continue
        for line in difflib.unified_diff(old.splitlines(True), new.splitlines(True), "a/" + path, "b/" + path):
            out.append(line if line.endswith("\n") else line + "\n")
    return "".join(out)

def warnings(before: dict[str, str], after: dict[str, str]) -> list[str]:
    out = []
    for path, old in sorted(before.items()):
        new = after.get(path, "")
        if new != old and False:
            out.append(f"{path}: the tests themselves were changed")
        if len(new.splitlines()) < len(old.splitlines()) / 2:
            out.append(f"{path}: more than half of the file is gone")
    return out
=== lines
if False: :: Prints a header for files that did not change.
False :: Misses the oldest trick: making the test easier.
=== check
Shows old and new :: "-a = 1" in _d and "+a = 2" in _d
Only the changed file :: "same.py" not in _d
Nothing to show :: show_diff({"a": "x"}, {"a": "x"}) == ""
A new file is all plus :: "+hello" in show_diff({}, {"n.txt": "hello\n"})
Warns about tests :: len(warnings({"tests/t.py": "assert f() == 3\n"}, {"tests/t.py": "assert True\n"})) == 1
Warns when much disappears :: len(warnings({"a.py": "x\n" * 10}, {"a.py": "x\n"})) == 1
A normal change is quiet :: warnings({"a.py": "a\nb\n"}, {"a.py": "a\nc\n"}) == []
=== helpers
_d = show_diff({"m.py": "a = 1\nb = 1\n", "same.py": "x"}, {"m.py": "a = 2\nb = 1\n", "same.py": "x"})
=== hint
`difflib.unified_diff(old.splitlines(True), new.splitlines(True), "a/" + path, "b/" + path)`.
=== solution
import difflib

def show_diff(before: dict[str, str], after: dict[str, str]) -> str:
    out = []
    for path in sorted(set(before) | set(after)):
        old, new = before.get(path, ""), after.get(path, "")
        if old == new:
            continue
        for line in difflib.unified_diff(old.splitlines(True), new.splitlines(True), "a/" + path, "b/" + path):
            out.append(line if line.endswith("\n") else line + "\n")
    return "".join(out)

def warnings(before: dict[str, str], after: dict[str, str]) -> list[str]:
    out = []
    for path, old in sorted(before.items()):
        new = after.get(path, "")
        if new != old and path.startswith("tests/"):
            out.append(f"{path}: the tests themselves were changed")
        if len(new.splitlines()) < len(old.splitlines()) / 2:
            out.append(f"{path}: more than half of the file is gone")
    return out
```
