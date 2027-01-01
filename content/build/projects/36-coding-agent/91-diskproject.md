---
title: Work on a copy and save without losing anything
stage: The working program
file: diskproject.py
gives: The agent works on a copy, and your folder changes only in one careful step
prod: An agent can work for several minutes while you keep typing in the same folder. Checking whether a file has changed since it was last read stops the agent from writing over your work.
deep: coding-agents | security
---
Your tools work with a dictionary of files. This was no shortcut. It is a good design, because the agent can do what it likes in there, and your real folder does not change. Only two steps are missing: loading the folder, and saving the changes at the end.

## Loading: not everything

A project folder contains a lot that the agent should not see: thousands of files of installed libraries, the hidden folder `.git`, files called `.env` with passwords, and pictures. `os.walk` goes through all folders, and you can tell it where not to go:

```python
import os

os.makedirs("demo/src"), os.makedirs("demo/.git")
for path in ["demo/src/a.py", "demo/.git/config", "demo/README.md"]:
    open(path, "w").close()

for root, dirs, names in os.walk("demo"):
    dirs[:] = [d for d in dirs if not d.startswith(".")]
    print(root.replace(os.sep, "/"), sorted(names))
```

```output
demo ['README.md']
demo/src ['a.py']
```

`dirs[:] = ...` changes the list **itself**, and `os.walk` looks at this list to decide where to go next. With `dirs = ...` you would only create a new list, and nobody would notice.

## Saving: somebody else may have been faster

The agent works for five minutes. Meanwhile you correct something in the same file. If the agent simply writes its version now, your work is gone, without a word.

So before writing, compare the file on the disk with what you loaded in the beginning. If it is different, stop:

```python
loaded, on_disk, new = "a = 1", "a = 1  # mine", "a = 2"
print("safe to write" if on_disk == loaded else "changed by someone else, stop")
```

```output
changed by someone else, stop
```

## All or nothing

Check **all** files first, and only then write. If you check and write one after another, and the third file is a problem, two have already been changed. A half-finished change is often worse than none.

```predict
Q: The agent changes two files. In the meantime you have edited the second one. What should be in your folder afterwards?
- The first file changed, the second one yours >> That is half a change. The two probably belong together.
- Both changed by the agent >> Then your own work is lost.
+ Nothing changed, and a message that names the second file >> Nobody has lost anything, and you can decide what to do.
```

```build
=== task
Two lines are missing:

1. In `load_project`, tell `os.walk` to leave out folders that begin with a dot, and `node_modules`.
2. In `save_changes`, stop if `current` is no longer the same as `before.get(path)`.
=== starter
import os
from tools import safe_path

LARGEST = 200_000

def read_text(path: str) -> str | None:
    try:
        with open(path, encoding="utf-8", newline="") as f:
            text = f.read()
    except (UnicodeDecodeError, FileNotFoundError):
        return None
    return None if "\0" in text else text

def load_project(folder: str) -> dict[str, str]:
    files = {}
    for root, dirs, names in os.walk(folder):
        pass
        for name in names:
            full = os.path.join(root, name)
            if name.startswith(".env") or os.path.islink(full) or os.path.getsize(full) > LARGEST:
                continue
            text = read_text(full)
            if text is not None:
                files[os.path.relpath(full, folder).replace(os.sep, "/")] = text
    return files

def save_changes(folder: str, before: dict[str, str], after: dict[str, str]) -> list[str]:
    changed = [p for p in sorted(after) if after[p] != before.get(p)]
    for path in changed:
        current = read_text(os.path.join(folder, safe_path(path)))
        if False:
            raise RuntimeError(f"{path} was changed by someone else in the meantime. Nothing was written.")
    for path in changed:
        full = os.path.join(folder, path)
        os.makedirs(os.path.dirname(full), exist_ok=True)
        with open(full, "w", encoding="utf-8", newline="") as f:
            f.write(after[path])
    return changed
=== lines
pass :: Reads `.git` and every library, thousands of files that eat the context, plus `.env` folders with secrets.
if False: :: Overwrites whatever you typed in the meantime.
=== check
Reads a project :: _in(lambda d: sorted(load_project(d))) == ["README.md", "src/a.py"]
Writes only what changed :: _in(_change) == (["src/a.py"], "new")
Creates new files and folders :: _in(lambda d: (save_changes(d, load_project(d), {**load_project(d), "x/y.py": "1"}), _read(d, "x/y.py"))[1]) == "1"
Your own edit is safe :: _in(_clash) == ("RuntimeError", "mine", "read me")
Skips what is not text :: _in(lambda d: (_put(d, "b.bin", b"\xff\xfe\x00"), "b.bin" in load_project(d))[1]) is False
Refuses a path outside :: _in(_outside) == "ValueError"
=== helpers
import tempfile
def _put(d, n, t):
    p = os.path.join(d, n); os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, "wb") as f: f.write(t if isinstance(t, bytes) else t.encode())
def _read(d, n):
    with open(os.path.join(d, n), "rb") as f: return f.read().decode()
def _in(fn):
    with tempfile.TemporaryDirectory() as d:
        _put(d, "README.md", "read me"); _put(d, "src/a.py", "old"); _put(d, ".git/x", "no"); _put(d, "node_modules/z.js", "no"); return fn(d)
def _change(d): b = load_project(d); return save_changes(d, b, {**b, "src/a.py": "new"}), _read(d, "src/a.py")
def _clash(d):
    b = load_project(d); _put(d, "src/a.py", "mine")
    try: save_changes(d, b, {"README.md": "changed", "src/a.py": "agent"})
    except RuntimeError as e: return type(e).__name__, _read(d, "src/a.py"), _read(d, "README.md")
def _outside(d):
    try: save_changes(d, {}, {"../evil.txt": "x"})
    except ValueError as e: return type(e).__name__
=== hint
`os.walk` lets you remove folders from `dirs` in place: `dirs[:] = ...`. Two loops: check all, then write all. Open files with `newline=""`, so that line endings stay as they are.
=== solution
import os
from tools import safe_path

LARGEST = 200_000

def read_text(path: str) -> str | None:
    try:
        with open(path, encoding="utf-8", newline="") as f:
            text = f.read()
    except (UnicodeDecodeError, FileNotFoundError):
        return None
    return None if "\0" in text else text

def load_project(folder: str) -> dict[str, str]:
    files = {}
    for root, dirs, names in os.walk(folder):
        dirs[:] = [d for d in dirs if not d.startswith(".") and d != "node_modules"]
        for name in names:
            full = os.path.join(root, name)
            if name.startswith(".env") or os.path.islink(full) or os.path.getsize(full) > LARGEST:
                continue
            text = read_text(full)
            if text is not None:
                files[os.path.relpath(full, folder).replace(os.sep, "/")] = text
    return files

def save_changes(folder: str, before: dict[str, str], after: dict[str, str]) -> list[str]:
    changed = [p for p in sorted(after) if after[p] != before.get(p)]
    for path in changed:
        current = read_text(os.path.join(folder, safe_path(path)))
        if current != before.get(path):
            raise RuntimeError(f"{path} was changed by someone else in the meantime. Nothing was written.")
    for path in changed:
        full = os.path.join(folder, path)
        os.makedirs(os.path.dirname(full), exist_ok=True)
        with open(full, "w", encoding="utf-8", newline="") as f:
            f.write(after[path])
    return changed
```

## What you have now

The agent can work on real projects without a risk to your own changes. You will meet this check again under the name **optimistic locking**: nobody is locked out, but before saving you look whether somebody else was faster.

Before anything is written, a person should see what will change.
