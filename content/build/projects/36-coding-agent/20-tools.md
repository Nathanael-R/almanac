---
title: Safe tools: paths and exact edits
stage: The parts that do the work
file: tools.py
gives: Reading, editing and testing, inside one folder only
prod: Using `../` to get out of a folder is called **path traversal**, and people were doing it long before AI. Real coding agents also run in a container or VM (a [[sandbox]]), because `run_tests` runs code the model has only just written.
deep: coding-agents#The working loop | tool-use#Shape the result | security#Sandboxes for generated code
---
A coding agent needs only three tools: read a file, change a file, and run the tests. The hard part is not what they can do, but what they must **not** do. The model makes mistakes, and it may also be tricked by a text it reads. So the safety has to be in the tools.

## Danger 1: a path that leads out

A path can contain `..`, which means "one folder up". With enough of them, one reaches any file on the computer, for example your keys. This is called **path traversal**. `posixpath.normpath` resolves the dots, and shows where a path really leads:

```python
import posixpath

for path in ["src/./price.py", "../secret", "src/../../secret", "/etc/passwd"]:
    clean = posixpath.normpath(path)
    print(f"{path:18} -> {clean:14} outside: {clean.startswith(('..', '/'))}")
```

```output
src/./price.py     -> src/price.py   outside: False
../secret          -> ../secret      outside: True
src/../../secret   -> ../secret      outside: True
/etc/passwd        -> /etc/passwd    outside: True
```

Look at the third one. It begins harmlessly with `src/`, and only the cleaned path shows the truth. So clean first, and then check. (`startswith` accepts several options in a tuple.)

## Danger 2: a change that does not happen

The model says: replace this text with that one. What if the text is not in the file, because the model remembers it slightly wrong? Python's `replace` changes nothing, and reports nothing:

```python
code = "a = 1\nb = 1\n"
print(repr(code.replace("c = 1", "c = 2")))
print(repr(code.replace("= 1", "= 2")))
print(code.count("c = 1"), code.count("= 1"))
```

```output
'a = 1\nb = 1\n'
'a = 2\nb = 2\n'
0 2
```

In the first case, nothing happened, and the model would believe that it did. In the second, two places were changed instead of one. So count first. Only if the text occurs **exactly once** is it clear what is meant.

## Errors are written for the model

An error such as "invalid edit" does not help. "The old text was found 0 times. Read the file and copy more of the surrounding text" says what to do next. The model will do it.

```predict
Q: You check for `..` at the beginning of the path, but **before** you clean it. Which path slips through?
- `../secret` >> It begins with two dots, so it is caught.
+ `src/../../secret` >> It begins with `src`, and only the cleaned version shows that it leads outside.
- `src/price.py` >> This one is allowed to pass.
```

```build
=== task
1. `safe_path` returns the cleaned path, and raises a `ValueError` if it begins with `..` or `/`.
2. `edit_file` counts how often `old` occurs. Unless that is exactly 1, it raises a `ValueError` with the number and advice on what to do.
=== starter
import posixpath

def safe_path(path: str) -> str:
    return path

def make_tools(files: dict[str, str], run_tests) -> dict:
    def read_file(path: str) -> str:
        """Read one file of the project. Use it before you edit."""
        return files[safe_path(path)]

    def edit_file(path: str, old: str, new: str) -> str:
        """Replace a piece of text that occurs exactly once in the file."""
        path = safe_path(path)
        files[path] = files[path].replace(old, new)
        return f"Changed {path}"

    return {"read_file": read_file, "edit_file": edit_file, "run_tests": run_tests}
=== lines
return path :: `../../.ssh/id_rsa` is a path too, and a poisoned README can ask for it. `posixpath.normpath` resolves the dots. After that, refuse everything that starts with `..` or `/`. Checking **before** normalising misses `src/../../x`.
.replace(old, new) :: If `old` is not there, this changes nothing and still says "Changed". The model believes it and moves on. If it is there five times, all five change. Both must be errors, with a message that helps.
=== check
Normal paths work :: safe_path("src/./price.py") == "src/price.py"
Cannot leave the project :: all(_raises(lambda p=p: safe_path(p)) for p in ["../secret", "/etc/passwd", "src/../../x"])
Edits a unique piece :: _edit("b", "X") == "a X c a"
Not found is an error :: "0" in _why("zzz")
Twice is an error too :: "2" in _why("a") :: `n = files[path].count(old)`
=== helpers
def _raises(f):
    try: f()
    except ValueError: return True
    return False
def _edit(o, n):
    f = {"x": "a b c a"}; make_tools(f, None)["edit_file"]("x", o, n); return f["x"]
def _why(o):
    try: _edit(o, "Q")
    except ValueError as e: return str(e)
    return ""
=== hint
`clean = posixpath.normpath(path)`; `if clean.startswith(("..", "/")): raise ValueError(...)`.
=== solution
import posixpath

def safe_path(path: str) -> str:
    clean = posixpath.normpath(path)
    if clean.startswith(("..", "/")):
        raise ValueError(f"{path} is outside the project")
    return clean

def make_tools(files: dict[str, str], run_tests) -> dict:
    def read_file(path: str) -> str:
        """Read one file of the project. Use it before you edit."""
        return files[safe_path(path)]

    def edit_file(path: str, old: str, new: str) -> str:
        """Replace a piece of text that occurs exactly once in the file."""
        path = safe_path(path)
        n = files[path].count(old)
        if n != 1:
            raise ValueError(f"The old text was found {n} times in {path}, it must be exactly 1. Read the file and copy more of the surrounding text.")
        files[path] = files[path].replace(old, new)
        return f"Changed {path}"

    return {"read_file": read_file, "edit_file": edit_file, "run_tests": run_tests}
```

## What you have now

Three tools with which even a confused model can do little harm. Real coding agents add a second wall and work in a [[sandbox]], because running the tests means running code that a model has just written.

The model can now ask for a tool. Who listens, does the work, and answers?
