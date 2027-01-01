---
title: Process a folder, each file exactly once
stage: The working program
file: inbox.py
gives: Run it every night, and no invoice is read twice or lost
prod: Compare the content, using its hash, and ignore the file name. People rename files, and they send the same invoice twice under different names.
deep: reliability | structured-output
---
A folder with 1,000 invoices raises questions that a single one does not. What if the program stops at number 700? What if one file is damaged? What if the same invoice arrives twice?

## A ledger of finished work

The answer to the first question is a **ledger**, a file with one line for each finished document. The program reads it at the start, skips everything that is in it, and adds a line after each file. You know the format from the chat client: JSON Lines, opened with mode `"a"`.

After writing, `f.flush()` pushes the line out at once. Without it, Python may keep it in memory for a while, and a crash would lose it.

## Recognise content, not names

People rename files, or send the same invoice again under a different name. If you compare names, the invoice counts as new and is paid twice. So you compare the **content**. A **hash** makes this practical. It turns any content into a short code, and the same content always gives the same code:

```python
import hashlib

def code(content):
    return hashlib.sha256(content).hexdigest()[:12]

print(code(b"Invoice 1042, total 92.50"))
print(code(b"Invoice 1042, total 92.50"))
print(code(b"Invoice 1042, total 92.51"))
```

```output
b7d05c41d050
b7d05c41d050
cc6faedea75e
```

One changed character gives a completely different code. (The full code has 64 characters. Only the beginning is shown here.)

## One bad file must not stop the rest

If reading a file raises an error, count it as failed and go on. Here it is right to catch `Exception`, which means nearly every error, because the program must get through the night. Do **not** write the file into the ledger, though. Then it will be tried again tomorrow.

```predict
Q: The program crashes at file 700 of 1,000. You start it again. What happens?
- It reads all 1,000 again >> That would cost 700 calls to the model for nothing.
+ It skips 699 finished files and goes on from there >> Their hashes are in the ledger. This works because each line was written immediately.
- It cannot start again >> The ledger is a normal file. It simply continues it.
```

```build
=== task
Three lines are wrong:

1. Use the hash of the content in `raw` as the key, not the name of the file.
2. Catch every error that a file can cause, not only a division by zero.
3. After each line, push it to the disk with `f.flush()`. Closing the ledger would make the next write fail.
=== starter
import hashlib, json, os

def read_ledger(path: str) -> list[dict]:
    if not os.path.exists(path):
        return []
    with open(path, encoding="utf-8") as f:
        return [json.loads(line) for line in f if line.strip()]

def run_folder(folder: str, read_one, ledger: str) -> dict[str, int]:
    known = {r["hash"] for r in read_ledger(ledger)}
    count = {"done": 0, "skipped": 0, "failed": 0}
    with open(ledger, "a", encoding="utf-8") as f:
        for name in sorted(n for n in os.listdir(folder) if n.endswith(".txt")):
            with open(os.path.join(folder, name), "rb") as doc:
                raw = doc.read()
            key = name
            if key in known:
                count["skipped"] += 1
                continue
            try:
                result = read_one(raw.decode("utf-8").replace("\r\n", "\n"))
            except ZeroDivisionError:
                count["failed"] += 1
                continue
            f.write(json.dumps({"hash": key, "file": name, **result}, ensure_ascii=False) + "\n")
            f.close()
            known.add(key)
            count["done"] += 1
    return count
=== lines
key = name :: A renamed copy counts as new, and the bill is paid twice.
except ZeroDivisionError: :: One unreadable file ends the night, and the 300 files behind it wait until tomorrow.
f.close() :: Keep the ledger open but push every line out at once. What sits in memory is lost in a crash.
=== check
Reads all of them :: _night()[0] == {"done": 4, "skipped": 0, "failed": 0}
The second night does nothing :: _night()[1] == {"done": 0, "skipped": 4, "failed": 0}
A renamed copy is not new :: _copy() == {"done": 1, "skipped": 1, "failed": 0}
One bad file does not stop the rest :: _bad() == ({"done": 1, "skipped": 0, "failed": 1}, 1)
After a crash it goes on :: _crash() == 2
=== helpers
import tempfile
from invoices import INVOICES, model
from repairing import extract
def _in(files, fn):
    with tempfile.TemporaryDirectory() as d:
        for n, t in files.items():
            with open(os.path.join(d, n), "w", encoding="utf-8") as f: f.write(t)
        return fn(d, os.path.join(d, "ledger.jsonl"))
def _one(t): return extract(t, model)
def _night(): return _in({f"{i}.txt": t for i, (t, _) in enumerate(INVOICES)}, lambda d, l: [run_folder(d, _one, l), run_folder(d, _one, l)])
def _copy(): t = INVOICES[0][0]; return _in({"a.txt": t, "b.txt": t}, lambda d, l: run_folder(d, _one, l))
def _lines(l):
    with open(l, encoding="utf-8") as f: return len(f.readlines())
def _bad(): return _in({"a.txt": "???", "b.txt": INVOICES[1][0]}, lambda d, l: (run_folder(d, _one, l), _lines(l)))
def _crash():
    n = [0]
    def stop(t):
        n[0] += 1
        if n[0] == 3: raise KeyboardInterrupt
        return {"data": {}, "calls": 1, "review": False}
    def go(d, l):
        try: run_folder(d, stop, l)
        except KeyboardInterrupt: return _lines(l)
    return _in({f"{i}.txt": str(i) for i in range(4)}, go)
=== hint
Open the ledger with mode `"a"` around the loop. Read the known hashes before that.
=== solution
import hashlib, json, os

def read_ledger(path: str) -> list[dict]:
    if not os.path.exists(path):
        return []
    with open(path, encoding="utf-8") as f:
        return [json.loads(line) for line in f if line.strip()]

def run_folder(folder: str, read_one, ledger: str) -> dict[str, int]:
    known = {r["hash"] for r in read_ledger(ledger)}
    count = {"done": 0, "skipped": 0, "failed": 0}
    with open(ledger, "a", encoding="utf-8") as f:
        for name in sorted(n for n in os.listdir(folder) if n.endswith(".txt")):
            with open(os.path.join(folder, name), "rb") as doc:
                raw = doc.read()
            key = hashlib.sha256(raw).hexdigest()
            if key in known:
                count["skipped"] += 1
                continue
            try:
                result = read_one(raw.decode("utf-8").replace("\r\n", "\n"))
            except Exception:
                count["failed"] += 1
                continue
            f.write(json.dumps({"hash": key, "file": name, **result}, ensure_ascii=False) + "\n")
            f.flush()
            known.add(key)
            count["done"] += 1
    return count
```

## What you have now

A job you can start as often as you like. Doing it twice does no harm, because finished work is recognised. This property is called [[idempotency|idempotent]], and you will meet it again wherever something important runs automatically.

The records are in the ledger. The accountants would like a table.
