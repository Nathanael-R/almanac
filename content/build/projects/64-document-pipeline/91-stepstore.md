---
title: Checkpoints that survive the night
stage: The working program
file: stepstore.py
gives: After a crash the job continues at the very step it had reached
prod: Temporal, Airflow and AWS Step Functions are large versions of this table. Once you have written it, their documentation reads like a list of features you already wanted.
deep: orchestration | reliability
---
Your `run_steps` writes down each finished step in `done`, a dict. A dict dies with the process. But `run_steps` only ever asks three things of it: is the key **in** it, **get** it, **set** it.

So build an object that answers the same three questions from a database. `run_steps` will not notice, and you do not change a line of it.

```build
=== task
`StepStore(path)` supports `(doc, step) in store`, `store[doc, step]` and `store[doc, step] = value`, with values as JSON. It also keeps one row per document: `begin(doc, kind)` returns the number of tries so far plus one, `finish(doc, status, detail)` closes it, `status_of(doc)` returns the status or `None`, and `listed(status)` gives `[(doc, kind, detail)]`.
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
