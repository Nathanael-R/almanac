---
title: Never lose a write
stage: The working program
file: journal.py
gives: What the database has confirmed is still there after a power cut
prod: Postgres calls this the WAL and Redis calls it the AOF. Kafka is built around the same idea. You write down what you're about to do before you do it, so you can recover after a crash.
deep: vector-databases | reliability
---
Your collection lives in memory. A database must do better: once it has said "saved", the data survives. Writing the whole collection to disk after every change is far too slow.

The answer is a **journal**: append one short line per change. After a restart, read all lines and do them again. The journal is the truth, and the memory is only a fast copy of it.

```build
=== task
`write(record)` appends one JSON line and forces it to the disk with `flush` and `os.fsync`. `read()` returns all records. It ignores a half-written **last** line and cuts it off the file; other damage raises `ValueError`. `replace(records)` swaps the whole file for a shorter one, all or nothing.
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
