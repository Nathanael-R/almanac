---
title: A journal that survives a power cut
stage: The working program
file: journal.py
gives: What the database has confirmed is still there after a crash
prod: Postgres calls this the WAL and Redis calls it the AOF. Kafka is built around the same idea. You write down what you're about to do before you do it, so you can recover after a crash.
deep: vector-databases | reliability
---
When a database says "saved", people rely on it. Your collection is in memory, so a crash loses everything. You could write all vectors to the disk after each change, but with a million vectors that takes many seconds, for one single change.

## Write down the change, not the result

The solution is a **journal**. For every change, one short line is added at the end of a file: "put a", "delete b". After a restart you read all lines and do everything again, in the same order:

```python
lines = [("put", "a", 1), ("put", "b", 2), ("delete", "a", None), ("put", "b", 3)]
data = {}
for op, key, value in lines:
    if op == "put":
        data[key] = value
    else:
        data.pop(key, None)
print(data)
```

```output
{'b': 3}
```

The journal is the truth, and the memory is only a fast copy. You know the principle from the corrections in the message sorter.

## "Written" is not yet written

When a program writes to a file, the data waits in two places before it reaches the disk:

1. in the program itself, until `flush()`,
2. in the operating system, until `os.fsync()`.

After `flush` alone, the data survives a crash of your program, but not a power cut. Only after `fsync` may you say "saved".

## Half a line

If the power fails during writing, the last line is incomplete. That change was never confirmed, so you may drop it. But you must also **cut it off the file**. Otherwise the next line is attached to the broken half:

```python
good, torn = b'{"n": 1}\n', b'{"n":'
content = good + torn
print((content + b'{"n": 2}\n').split(b"\n"))
print((content[:len(good)] + b'{"n": 2}\n').split(b"\n"))
```

```output
[b'{"n": 1}', b'{"n":{"n": 2}', b'']
[b'{"n": 1}', b'{"n": 2}', b'']
```

(`b'...'` is a string of bytes, the way a file really stores it.) In the first case, the new line is lost as well.

```predict
Q: A line in the **middle** of the journal cannot be read. What should happen at the start?
- Skip it, the others are fine >> Then a change is missing, and nobody knows which. Perhaps it was a deletion.
+ Stop with an error that names the line >> A crash can only damage the end. Damage in the middle has another cause, and a person has to look at it.
- Start with an empty database >> That would turn a small problem into the largest possible one.
```

```build
=== task
Three times, `pass` stands where something important is missing:

1. In `write`, after `flush`, force the data onto the disk: `os.fsync(self.file.fileno())`.
2. In `read`, cut off the incomplete last line: `self.file.truncate(good)`.
3. In `replace`, put the new file in the place of the old one with `os.replace(new, old)`. This happens completely or not at all.
=== starter
import json, os

class Journal:
    def __init__(self, path: str):
        self.path, self.file = path, open(path, "a+b")

    def write(self, record: dict) -> None:
        self.file.write(json.dumps(record).encode() + b"\n")
        self.file.flush()
        pass

    def read(self) -> list[dict]:
        self.file.seek(0)
        out, good, lines = [], 0, self.file.read().split(b"\n")
        for i, line in enumerate(lines[:-1]):
            try:
                out.append(json.loads(line))
            except ValueError:
                raise ValueError(f"Line {i + 1} of {self.path} is damaged") from None
            good += len(line) + 1
        if lines[-1]:
            pass
        self.file.seek(0, os.SEEK_END)
        return out

    def replace(self, records: list[dict]) -> None:
        with open(self.path + ".new", "wb") as f:
            f.write(b"".join(json.dumps(r).encode() + b"\n" for r in records))
            f.flush()
            os.fsync(f.fileno())
        self.file.close()
        pass
        self.file = open(self.path, "a+b")

    def close(self) -> None:
        self.file.close()
=== lines
pass :: `flush` hands the line to the operating system, which keeps it in memory for some seconds. A power cut takes it away after you said "saved".
pass :: The next record is glued to the broken half, and then the damage sits in the middle.
pass :: The short file has to take the place of the long one.
=== check
Everything comes back :: _in(lambda p: _three(p).read()) == [{"n": 0}, {"n": 1}, {"n": 2}]
Also after a restart :: _in(lambda p: (_three(p).close(), _once(p))[1]) == 3
Forced to the disk :: _synced() == 1
A torn last line is dropped, and writing goes on :: _torn() == [{"n": 0}, {"n": 1}, {"n": 2}, {"n": 9}]
Damage in the middle is reported :: _broken() == "ValueError"
Can be made shorter :: _short() == [{"n": 7}, {"n": 8}]
=== helpers
import tempfile
_open = []
def _in(fn):
    with tempfile.TemporaryDirectory() as d:
        try: return fn(os.path.join(d, "j"))
        finally:
            for j in _open: j.close()
            _open.clear()
def _j(p): j = Journal(p); _open.append(j); return j
def _three(p): j = _j(p); [j.write({"n": i}) for i in range(3)]; return j
def _once(p): return len(_j(p).read())
def _synced():
    n = [0]; real = os.fsync
    def f(x): n[0] += 1; return real(x)
    def go(p): j = _j(p); n[0] = 0; j.write({}); return n[0]
    os.fsync = f
    try: return _in(go)
    finally: os.fsync = real
def _raw(p, t):
    with open(p, "a") as f: f.write(t)
def _torn():
    def go(p): _three(p).close(); _raw(p, '{"n": '); j = _j(p); j.read(); j.write({"n": 9}); return j.read()
    return _in(go)
def _broken():
    def go(p):
        _three(p).close(); _raw(p, '{"n\n{"n": 4}\n')
        try: _j(p).read()
        except ValueError as e: return "ValueError"
    return _in(go)
def _short():
    def go(p): j = _three(p); j.replace([{"n": 7}]); j.write({"n": 8}); return j.read()
    return _in(go)
=== hint
Keep the file open in mode `"a+b"`: you may read anywhere, and writing always goes to the end. Count the bytes of good lines while reading.
=== solution
import json, os

class Journal:
    def __init__(self, path: str):
        self.path, self.file = path, open(path, "a+b")

    def write(self, record: dict) -> None:
        self.file.write(json.dumps(record).encode() + b"\n")
        self.file.flush()
        os.fsync(self.file.fileno())

    def read(self) -> list[dict]:
        self.file.seek(0)
        out, good, lines = [], 0, self.file.read().split(b"\n")
        for i, line in enumerate(lines[:-1]):
            try:
                out.append(json.loads(line))
            except ValueError:
                raise ValueError(f"Line {i + 1} of {self.path} is damaged") from None
            good += len(line) + 1
        if lines[-1]:
            self.file.truncate(good)
        self.file.seek(0, os.SEEK_END)
        return out

    def replace(self, records: list[dict]) -> None:
        with open(self.path + ".new", "wb") as f:
            f.write(b"".join(json.dumps(r).encode() + b"\n" for r in records))
            f.flush()
            os.fsync(f.fileno())
        self.file.close()
        os.replace(self.path + ".new", self.path)
        self.file = open(self.path, "a+b")

    def close(self) -> None:
        self.file.close()
```

## What you have now

A file that keeps what was promised. Postgres works in this way, and calls the journal the *write-ahead log*.

You now have an index, a filter, tombstones and a journal. Each works alone. Putting them together brings up one new question.
