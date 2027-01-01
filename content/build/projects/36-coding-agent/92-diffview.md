---
title: Show the change as a diff
stage: The working program
file: diffview.py
gives: A change that a person can judge in ten seconds
prod: This is git's [[patch]] format, so developers already know how to read it. Showing the change lets people check it for themselves, which beats "I fixed it".
deep: coding-agents | ai-ux
---
The agent says: "I have fixed it." Would you let it write to your folder now? You want to see **what** it changed. But not as three complete files, because nobody reads those. Show only the changed lines, with a few around them. This is a **diff**, and every developer knows how to read one.

## Python can do it

```python
import difflib

old = "def area(w, h):\n    return w + h\n"
new = "def area(w, h):\n    return w * h\n"
print("".join(difflib.unified_diff(old.splitlines(True), new.splitlines(True), "a/area.py", "b/area.py")))
```

```output
--- a/area.py
+++ b/area.py
@@ -1,2 +1,2 @@
 def area(w, h):
-    return w + h
+    return w * h
```

Lines with `-` are gone, and lines with `+` are new. The others are there for orientation. The line with `@@` says where in the file this is.

`splitlines(True)` cuts a text into lines and keeps the line breaks.

## Two things people easily overlook

A diff shows everything, but a tired person does not notice everything. So the program points to two things itself.

**The tests were changed.** The easiest way to make a failing test pass is to change the test. Models do find this way sometimes. It is not always wrong, but a person must know about it.

**Much of a file has disappeared.** Sometimes a model writes "the rest stays the same" instead of the rest.

```python
old, new = "line\n" * 40, "line\n" * 3 + "# the rest stays the same\n"
print(len(old.splitlines()), "->", len(new.splitlines()), len(new.splitlines()) < len(old.splitlines()) / 2)
```

```output
40 -> 4 True
```

```predict
Q: The agent reports: "All tests pass now." The diff shows one change in `tests/test_price.py` and none in `src/`. What do you think?
- Good, the test was wrong >> Possible. But you would want to be told that, and to decide it yourself.
+ Be careful: the test may have been adapted to the bug >> The tests are green because the question was changed, not the answer. This is exactly what the warning is for.
- The tests did not really run >> They did. They only test something different now.
```

```build
=== task
Two lines are wrong:

1. In `show_diff`, skip files that have not changed.
2. In `warnings`, add a warning for each changed file under `tests/`.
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

## What you have now

A change that a person can check, and warnings for the two things they would most likely miss. The format is the same as in Git, where a stored diff is called a [[patch]].

Every part is ready. The last lesson puts them in the order that protects you.
