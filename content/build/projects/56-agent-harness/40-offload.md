---
title: Offloading: move long results into a file
stage: The parts that do the work
file: offload.py
gives: A context that stays readable after fifty steps
prod: If you leave a 200,000-character log in the conversation, you pay for it again on every turn. Cutting it off without saying so is worse, because the model thinks it has read the whole file.
deep: harness#Long results go to a file | context-engineering#Tool results are context too
---
The agent asks for the sales of a week and gets 121 lines. It needs only the last one, with the total. But all of them are now in the conversation, and are sent again and paid for at every following step. And the important line is harder to find.

What would you do with a report of 121 lines? You would put it in a folder, remember where it is, and look things up when necessary. That is [[offloading]].

## Show the beginning, a note, and the end

```python
from office import sales_rows

rows = sales_rows().split("\n")
note = f"[{len(rows)} lines in all, saved in out/1a2b3c4d.txt. Use find or read_file.]"
print("\n".join(rows[:3] + [note, rows[-1]]))
```

```output
2026-12-07 order 4000 20 dollars
2026-12-08 order 4001 27 dollars
2026-12-09 order 4002 34 dollars
[121 lines in all, saved in out/1a2b3c4d.txt. Use find or read_file.]
TOTAL week 50: 7560 dollars, 120 orders
```

The **beginning** shows what the data looks like. The **note** says how much there is, and where the rest is. The **end** is there because totals and error messages often stand in the last line.

The note is the most important part. If you cut a text without saying so, the agent believes that there were only three orders that week.

The file name comes from a hash of the content. The same text gets the same name, so it is not saved twice.

## Careful: a line can be endless

Cutting by lines works only if there are lines. Data from the web often comes in a single one, with a million characters. So each line you show is cut as well, to 200 characters:

```python
one_line = "x" * 1_000_000
rows = one_line.split("\n")
print(len(rows), "line,", len("\n".join(rows[:3])), "characters shown")
print(len("\n".join(r[:200] for r in rows[:3])), "after cutting each line")
```

```output
1 line, 1000000 characters shown
200 after cutting each line
```

## Count from 1

`read_part` returns a piece of the file. People and models count lines from 1, and Python from 0. So line `start` is at the position `start - 1`.

```predict
Q: The agent gets a long log file. Which way of shortening it is the most dangerous?
- Move it into a file and leave a note >> It knows then that there is more, and can look it up.
+ Cut it off after 600 characters without saying anything >> It believes that it has read everything, and concludes that there were no errors.
- Send it completely >> That is expensive and distracting, but at least nothing is missing.
```

```build
=== task
Three things are wrong:

1. In `shorten`, write the note with the number of lines and the path, as in the example.
2. Cut each of the shown lines to 200 characters.
3. In `read_part`, begin at line `start`, counted from 1.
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

## What you have now

A conversation that stays short, even if the data is large. Everything is still there, only somewhere else, and `find` gets the right line.

The agent can now work through very long tasks. On a long way, though, it is easy to forget where you were going.

```play What does one long result cost?
range steps = 1 60 1 30 :: Steps after it
pick size = 3000:A page, 20000:A long log, 60000:A whole export :: The result (tokens)
===
import view
view.figures([("Left in the conversation", f"{size * steps:,} tokens read again", "bad"), ("Saved, 100 tokens shown", f"{100 * steps:,} tokens", "good")])
view.say("Caching makes the repeated reading cheaper, not free, and the text still takes up space in the window.")
```
