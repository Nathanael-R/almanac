---
title: Checkpoints in a database
stage: The working program
file: stepstore.py
gives: After a crash the job continues at the very step it had reached
prod: Temporal, Airflow and AWS Step Functions do this on a much larger scale. Now that you've built a small one, their documentation will make a lot more sense.
deep: orchestration | reliability
---
Your `run_steps` writes its notes into `done`, a dictionary. That has a problem: when the program crashes, the dictionary is gone too. The notes have to be in a file or a database.

Now you could rewrite `run_steps`. But look at what it really does with `done`. There are only three things:

```
(doc, name) in done          is there a note?
done[doc, name]              give it to me
done[doc, name] = value      write it down
```

So build an object that understands exactly these three things, and gets its answers from a database. `run_steps` will not notice the difference, and you do not change a single line of it.

## Python translates these signs into methods

```python
class Loud:
    def __contains__(self, key):
        return key == "a"
    def __getitem__(self, key):
        return f"the value of {key}"
    def __setitem__(self, key, value):
        print("store", key, "=", value)

done = Loud()
print("a" in done, "b" in done)
print(done["a"])
done["d", "read"] = 5
```

```output
True False
the value of a
store ('d', 'read') = 5
```

With two values in the brackets, the key arrives as a pair. That is just how `run_steps` uses it.

## Written is not yet safe

A database first collects changes, and makes them permanent only with `commit`. If you forget this, everything looks right, until the program ends:

```python
import os, sqlite3, tempfile

path = os.path.join(tempfile.mkdtemp(), "notes.db")
for commit in [False, True]:
    db = sqlite3.connect(path)
    db.execute("create table if not exists steps (name text)")
    db.execute("insert into steps values ('read')")
    if commit:
        db.commit()
    db.close()
    again = sqlite3.connect(path)
    print("commit:", commit, "| found afterwards:", again.execute("select count(*) from steps").fetchone()[0])
    again.close()
```

```output
commit: False | found afterwards: 0
commit: True | found afterwards: 1
```

## Count the tries

There are pages that make every program crash. Without a counter, such a page would be tried again and again. So a second table remembers for each document how often it has been started.

```predict
Q: `begin` sets `tries` to 1 each time a document is started again. What does that mean for a page that always crashes?
- It is tried once >> The counter says so. But what really happens?
+ It is tried for ever >> Each time it looks like the first attempt. The rule "give up after three tries" never applies.
- It is skipped >> Only if somebody notices that it has already failed.
```

```build
=== task
Two things are wrong in `StepStore`:

1. `__setitem__` writes, but never makes it permanent.
2. `begin` forgets the earlier tries. If the document is already there, add 1.
=== starter
import json, sqlite3

SCHEMA = """
CREATE TABLE IF NOT EXISTS steps (doc TEXT, step TEXT, value TEXT NOT NULL, PRIMARY KEY (doc, step));
CREATE TABLE IF NOT EXISTS docs (doc TEXT PRIMARY KEY, kind TEXT, status TEXT NOT NULL, tries INTEGER NOT NULL, detail TEXT NOT NULL);
"""

class StepStore:
    def __init__(self, path: str = ":memory:"):
        self.db = sqlite3.connect(path)
        self.db.executescript(SCHEMA)

    def __contains__(self, key: tuple[str, str]) -> bool:
        return self.db.execute("SELECT 1 FROM steps WHERE doc = ? AND step = ?", key).fetchone() is not None

    def __getitem__(self, key: tuple[str, str]):
        row = self.db.execute("SELECT value FROM steps WHERE doc = ? AND step = ?", key).fetchone()
        if row is None:
            raise KeyError(key)
        return json.loads(row[0])

    def __setitem__(self, key: tuple[str, str], value) -> None:
        self.db.execute("INSERT OR REPLACE INTO steps VALUES (?, ?, ?)", (*key, json.dumps(value)))
        pass

    def begin(self, doc: str, kind: str) -> int:
        self.db.execute("INSERT INTO docs VALUES (?, ?, 'working', 1, '{}') ON CONFLICT (doc) DO UPDATE SET status = 'working', tries = 1", (doc, kind))
        self.db.commit()
        return self.db.execute("SELECT tries FROM docs WHERE doc = ?", (doc,)).fetchone()[0]

    def finish(self, doc: str, status: str, detail: dict) -> None:
        self.db.execute("UPDATE docs SET status = ?, detail = ? WHERE doc = ?", (status, json.dumps(detail), doc))
        self.db.commit()

    def status_of(self, doc: str) -> str | None:
        row = self.db.execute("SELECT status FROM docs WHERE doc = ?", (doc,)).fetchone()
        return row[0] if row else None

    def listed(self, status: str) -> list[tuple[str, str, dict]]:
        rows = self.db.execute("SELECT doc, kind, detail FROM docs WHERE status = ? ORDER BY doc", (status,))
        return [(d, k, json.loads(t)) for d, k, t in rows]
=== lines
pass :: Written, but never committed. After a crash the step was never done, and a paid model call happens twice.
tries = 1 :: Forgets the earlier tries. A page that kills the program is tried for ever.
=== check
Works in run_steps without a change :: _in(lambda p: run_steps("d", 2, STEPS, StepStore(p))) == 12
After a crash it does not repeat :: _in(_crash) == ["a", "b", "b"]
Counts tries across restarts :: _in(lambda p: [StepStore(p).begin("d", "invoice") for _ in range(3)]) == [1, 2, 3]
Knows what is finished :: _in(lambda p: (_end(p), StepStore(p).status_of("d"), StepStore(p).status_of("x"))[1:]) == ("done", None)
Lists what waits :: _in(lambda p: (_end(p, "person", {"why": ["x"]}), StepStore(p).listed("person"))[1]) == [("d", "invoice", {"why": ["x"]})]
=== helpers
import gc, os, tempfile
from checkpoints import run_steps
STEPS = [("a", lambda x: x + 1), ("b", lambda x: x * 4)]
def _in(fn):
    d = tempfile.mkdtemp(); return fn(os.path.join(d, "s.db"))
def _end(p, status="done", detail=None): s = StepStore(p); s.begin("d", "invoice"); s.finish("d", status, detail or {})
def _crash(p):
    log, bad = [], [True]
    def a(x): log.append("a"); return x
    def b(x):
        log.append("b")
        if bad[0]: raise KeyboardInterrupt
        return x
    s = StepStore(p)
    try: run_steps("d", 1, [("a", a), ("b", b)], s)
    except KeyboardInterrupt: bad[0] = False
    s.db.close(); run_steps("d", 1, [("a", a), ("b", b)], StepStore(p)); return log
=== hint
`store[doc, step]` calls `__getitem__(self, key)` with the pair as `key`. `in` calls `__contains__`.
=== solution
import json, sqlite3

SCHEMA = """
CREATE TABLE IF NOT EXISTS steps (doc TEXT, step TEXT, value TEXT NOT NULL, PRIMARY KEY (doc, step));
CREATE TABLE IF NOT EXISTS docs (doc TEXT PRIMARY KEY, kind TEXT, status TEXT NOT NULL, tries INTEGER NOT NULL, detail TEXT NOT NULL);
"""

class StepStore:
    def __init__(self, path: str = ":memory:"):
        self.db = sqlite3.connect(path)
        self.db.executescript(SCHEMA)

    def __contains__(self, key: tuple[str, str]) -> bool:
        return self.db.execute("SELECT 1 FROM steps WHERE doc = ? AND step = ?", key).fetchone() is not None

    def __getitem__(self, key: tuple[str, str]):
        row = self.db.execute("SELECT value FROM steps WHERE doc = ? AND step = ?", key).fetchone()
        if row is None:
            raise KeyError(key)
        return json.loads(row[0])

    def __setitem__(self, key: tuple[str, str], value) -> None:
        self.db.execute("INSERT OR REPLACE INTO steps VALUES (?, ?, ?)", (*key, json.dumps(value)))
        self.db.commit()

    def begin(self, doc: str, kind: str) -> int:
        self.db.execute("INSERT INTO docs VALUES (?, ?, 'working', 1, '{}') ON CONFLICT (doc) DO UPDATE SET status = 'working', tries = tries + 1", (doc, kind))
        self.db.commit()
        return self.db.execute("SELECT tries FROM docs WHERE doc = ?", (doc,)).fetchone()[0]

    def finish(self, doc: str, status: str, detail: dict) -> None:
        self.db.execute("UPDATE docs SET status = ?, detail = ? WHERE doc = ?", (status, json.dumps(detail), doc))
        self.db.commit()

    def status_of(self, doc: str) -> str | None:
        row = self.db.execute("SELECT status FROM docs WHERE doc = ?", (doc,)).fetchone()
        return row[0] if row else None

    def listed(self, status: str) -> list[tuple[str, str, dict]]:
        rows = self.db.execute("SELECT doc, kind, detail FROM docs WHERE status = ? ORDER BY doc", (status,))
        return [(d, k, json.loads(t)) for d, k, t in rows]
```

## What you have now

Notes that survive the night. You have replaced a dictionary by a database without touching the code that uses it. It works because the two have the same **interface**, and this is one of the most useful ideas in programming.

Everything is ready for the first real night.
