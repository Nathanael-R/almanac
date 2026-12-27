---
title: Tools that cannot do damage
stage: The parts that do the work
file: tools.py
gives: Reading, editing and testing, inside one folder only
prod: Escaping a folder with `../` is called **path traversal** and predates AI by decades. Production coding agents also run inside an isolated container or VM (a [[sandbox]]) because `run_tests` executes arbitrary code the model just wrote.
deep: coding-agents#The working loop | tool-use#Shape the result | security#Sandboxes for generated code
---
You might imagine a coding agent needs dozens of fancy capabilities, yet three tiny tools are enough to find and fix real bugs: read a file, edit a file, and run the test suite. The craft is not in adding more tools, but in designing guardrails that keep mistakes harmless and easy for the model to recover from.

Two guardrails carry almost all the weight. First, normalise every file path and block anything that steps outside the project folder; otherwise a stray or malicious `../../.ssh/id_rsa` slips right past you. Second, require `edit_file` to match an `old` snippet that appears **exactly once**: if it matches zero times or five times, fail loudly with a clear count so the model re-reads the file instead of silently corrupting it.

```build
=== task
`safe_path` cleans a path and raises `ValueError` if it leaves the project. `edit_file` replaces `old` with `new` only if `old` occurs exactly once. Otherwise it raises `ValueError` saying how often it was found.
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
