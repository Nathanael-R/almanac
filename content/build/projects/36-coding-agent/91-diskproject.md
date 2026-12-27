---
title: Work on real files without losing any
stage: The working program
file: diskproject.py
gives: The agent works on a copy, and your folder changes only in one careful step
prod: An agent can work for several minutes while you keep typing in the same folder. Checking whether a file has changed since it was last read stops the agent from writing over your work.
deep: coding-agents | security
---
Your tools work on a dict of files. Now real folders. The agent gets a **copy** in memory. Only at the end, after you have said yes, the changes go to disk.

Between reading and writing time passes. You may have edited the same file yourself. Writing over it would destroy your work without a word.

```build
=== task
`load_project(folder)` returns `{"path/with/slashes": text}`. Skip hidden folders, `node_modules`, links, files over 200,000 bytes and files that are not text. `save_changes(folder, before, after)` writes only what changed. First check **all** files: if one on disk is no longer as in `before`, raise `RuntimeError` naming it, and write nothing. It returns the changed paths.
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
