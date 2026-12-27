---
title: Long results go to a file
stage: The parts that do the work
file: offload.py
gives: A context that stays readable after fifty steps
prod: A single 200,000-character log dump left inside message history gets re-billed and re-read on every turn that follows, crowding out the actual task. Silently truncating it is even riskier, because the model assumes the stub is the whole file and draws wrong conclusions.
deep: harness#Long results go to a file | context-engineering#Tool results are context too
---
Picture an agent calling a sales report tool that dumps 121 lines of order rows when the agent only needs the grand total at the bottom, or one customer's row in the middle. Stuffing every giant tool output straight into chat history bloats the context window, slows down reasoning, and gets billed over and over on every turn that follows.

The cleaner pattern is [[offloading]]: save the full output to a scratch file, show the agent just the opening lines and the final line, and leave a clear signpost with the line count and file path. That way the agent knows data was tucked away and can use `find` or `read_part` to inspect exactly what it needs, just as you would.

```build
=== task
`shorten` returns texts up to `limit` characters unchanged. Longer ones go into `files` under `out/<first 8 of the SHA-256>.txt`. Return the first `head` lines, a note with the number of lines and the path, and the last line. **No shown line may be longer than 200 characters**: a file can be one single line. `read_part` returns lines `start` (from 1) to `start + lines - 1`. `find` returns matching lines with their numbers, at most 20, and says how many more there are. An unknown path raises `ValueError`.
=== starter
import hashlib

def shorten(text: str, files: dict, limit: int = 600, head: int = 3) -> str:
    if len(text) <= limit:
        return text
    path = f"out/{hashlib.sha256(text.encode()).hexdigest()[:8]}.txt"
    files[path] = text
    rows = text.split("\n")
    note = ""
    return "\n".join(rows[:head] + [note, rows[-1][-200:]])

def _rows(files: dict, path: str) -> list[str]:
    if path not in files:
        raise ValueError(f"No file {path}")
    return files[path].split("\n")

def read_part(files: dict, path: str, start: int = 1, lines: int = 20) -> str:
    rows = _rows(files, path)
    return "\n".join(rows[start:start + lines])

def find(files: dict, path: str, word: str) -> str:
    hits = [f"{i}: {r[:200]}" for i, r in enumerate(_rows(files, path), 1) if word in r]
    more = [f"[{len(hits) - 20} more]"] if len(hits) > 20 else []
    return "\n".join(hits[:20] + more) or f"{word!r} is not in {path}"
=== lines
note = "" :: Cuts silently. The agent now thinks the week had three orders.
rows[:head] :: A JSON file is often one line with a million characters. The "short" version is then the whole thing.
rows[start:start + lines] :: People and models count lines from 1. The first line is never shown.
=== check
Short texts stay :: shorten("ok", {}) == "ok"
Long ones are saved whole :: _long()[1] == [sales_rows()]
It says so :: "121 lines" in _long()[0] and "out/" in _long()[0]
The end is visible :: "TOTAL" in _long()[0]
One giant line is cut too :: len(shorten("x" * 100000, {})) < 1000
Reads from line 1 :: read_part({"a": "1\n2\n3\n4"}, "a", 1, 2) == "1\n2"
Finds with line numbers :: find({"a": "x\ncat\ny\ncat"}, "a", "cat") == "2: cat\n4: cat"
Does not flood :: "5 more" in find({"a": "\n".join(["cat"] * 25)}, "a", "cat")
=== helpers
from office import sales_rows
def _long(): f = {}; return shorten(sales_rows(), f), list(f.values())
=== hint
Join with line breaks: the first lines, the note, the last line.
=== solution
import hashlib

def shorten(text: str, files: dict, limit: int = 600, head: int = 3) -> str:
    if len(text) <= limit:
        return text
    path = f"out/{hashlib.sha256(text.encode()).hexdigest()[:8]}.txt"
    files[path] = text
    rows = text.split("\n")
    note = f"[{len(rows)} lines in all, saved in {path}. Use find or read_file.]"
    return "\n".join([r[:200] for r in rows[:head]] + [note, rows[-1][-200:]])

def _rows(files: dict, path: str) -> list[str]:
    if path not in files:
        raise ValueError(f"No file {path}")
    return files[path].split("\n")

def read_part(files: dict, path: str, start: int = 1, lines: int = 20) -> str:
    rows = _rows(files, path)
    return "\n".join(rows[start - 1:start - 1 + lines])

def find(files: dict, path: str, word: str) -> str:
    hits = [f"{i}: {r[:200]}" for i, r in enumerate(_rows(files, path), 1) if word in r]
    more = [f"[{len(hits) - 20} more]"] if len(hits) > 20 else []
    return "\n".join(hits[:20] + more) or f"{word!r} is not in {path}"
```

```play What does one long result cost?
range steps = 1 60 1 30 :: Steps after it
pick size = 3000:A page, 20000:A long log, 60000:A whole export :: The result (tokens)
===
import view
view.figures([("Left in the conversation", f"{size * steps:,} tokens read again", "bad"), ("Saved, 100 tokens shown", f"{100 * steps:,} tokens", "good")])
view.say("Caching makes the repeated reading cheaper, not free, and the text still takes up space in the window.")
```
