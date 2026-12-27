---
title: Give it a memory that survives a restart
stage: One running service
file: store.py
node: store
gives: Documents, jobs and answers are still there after a crash
prod: You could move these tables to Postgres with pgvector as they are. The lock below would become `SELECT ... FOR UPDATE SKIP LOCKED`, and you'd use migrations to change the tables.
deep: architecture | reliability | python-and-services
---
So far every part kept its things in a list or a dict. Stop the process and all of it is gone. A real service keeps its **state** in a database, and nothing else in the process matters: you can kill it at any moment and start another.

Five tables are enough:

- `documents`: what a customer uploaded, and which version of it is **live**
- `files`: the original bytes. In production these go to S3.
- `jobs`: work that is still to do
- `chunks`: passages with their vectors, per version
- `answers`: every answer given, with its trace

The most important part is not the tables. It is `tx`, the **transaction**: either everything inside it happens, or nothing does.

```predict
Q: An upload writes the document row. The process dies before it writes the job row. There was no transaction. What does the customer see tomorrow?
+ `pending`, forever >> The document exists, but no job will ever pick it up. No error, no log line. With one transaction neither row would exist, and the customer would simply upload again.
- An error, because the job is missing >> Nobody looks for a missing job. Things that never started do not raise errors.
```

```build
=== task
`tx` starts with `BEGIN IMMEDIATE`, hands out the connection, and ends with `COMMIT`. If anything inside raises, it does `ROLLBACK` and lets the error continue. `rows` returns a list of plain dicts. Both hold the lock, because the web server uses several threads.
=== starter
import sqlite3, threading
from contextlib import contextmanager

SCHEMA = """
CREATE TABLE IF NOT EXISTS files (hash TEXT PRIMARY KEY, content BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT, tenant TEXT NOT NULL, filename TEXT NOT NULL, hash TEXT NOT NULL,
  status TEXT NOT NULL, error TEXT, live INTEGER NOT NULL DEFAULT 0, UNIQUE (tenant, filename));
CREATE TABLE IF NOT EXISTS jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT, doc INTEGER NOT NULL, hash TEXT NOT NULL, status TEXT NOT NULL,
  worker TEXT, until REAL, due REAL NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, created REAL NOT NULL);
CREATE TABLE IF NOT EXISTS chunks (
  doc INTEGER NOT NULL, version INTEGER NOT NULL, position INTEGER NOT NULL, heading TEXT, content TEXT NOT NULL,
  vector TEXT NOT NULL, PRIMARY KEY (doc, version, position));
CREATE TABLE IF NOT EXISTS answers (
  id INTEGER PRIMARY KEY AUTOINCREMENT, tenant TEXT NOT NULL, at REAL NOT NULL, question TEXT NOT NULL,
  state TEXT NOT NULL, ms REAL NOT NULL, cost REAL NOT NULL, spans TEXT NOT NULL);
"""

class Store:
    def __init__(self, path: str = ":memory:"):
        self.db = sqlite3.connect(path, check_same_thread=False, isolation_level=None)
        self.db.row_factory = sqlite3.Row
        self.lock = threading.RLock()
        self.db.executescript(SCHEMA)

    @contextmanager
    def tx(self):
        yield self.db

    def rows(self, sql: str, *values) -> list[dict]:
        return self.db.execute(sql, values).fetchall()
=== lines
UNIQUE (tenant, filename) :: The database itself refuses two documents with one name. A check in Python can be overtaken by a second request. This rule cannot.
yield self.db :: No beginning and no end. Every statement counts at once, so a crash halfway leaves half the work behind.
.fetchall() :: These are `sqlite3.Row` objects, tied to the database. Turn them into plain dicts, so the rest of the code never knows which database it was.
=== check
Keeps what was written :: _names(_two()) == ["a.txt", "b.txt"]
An error undoes all of it :: _broken() == ([], "ValueError")
The store still works after an error :: _after() == ["c.txt"]
Rows are plain dicts :: type(_two().rows("SELECT * FROM documents")[0]) is dict
The same name twice is refused :: _twice() == "IntegrityError"
Survives a restart :: _restart() == ["a.txt"]
=== helpers
import os, tempfile
def _add(db, n): db.execute("INSERT INTO documents (tenant, filename, hash, status) VALUES ('acme', ?, 'h', 'pending')", (n,))
def _names(s): return [r["filename"] for r in s.rows("SELECT * FROM documents ORDER BY filename")]
def _two():
    s = Store()
    with s.tx() as db: _add(db, "a.txt"); _add(db, "b.txt")
    return s
def _fail(s):
    try:
        with s.tx() as db: _add(db, "a.txt"); raise ValueError("crash")
    except ValueError as e: return type(e).__name__
def _broken(): s = Store(); e = _fail(s); return _names(s), e
def _after():
    s = Store(); _fail(s)
    with s.tx() as db: _add(db, "c.txt")
    return _names(s)
def _twice():
    s = _two()
    try:
        with s.tx() as db: _add(db, "a.txt")
    except Exception as e: return type(e).__name__
def _restart():
    with tempfile.TemporaryDirectory() as d:
        p = os.path.join(d, "t.db"); s = Store(p)
        with s.tx() as db: _add(db, "a.txt")
        s.db.close(); s = Store(p); out = _names(s); s.db.close(); return out
=== hint
`with self.lock:` around everything. Then `BEGIN IMMEDIATE`, and `try: yield self.db` / `except BaseException: ROLLBACK; raise` / `else: COMMIT`.
=== solution
import sqlite3, threading
from contextlib import contextmanager

SCHEMA = """
CREATE TABLE IF NOT EXISTS files (hash TEXT PRIMARY KEY, content BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT, tenant TEXT NOT NULL, filename TEXT NOT NULL, hash TEXT NOT NULL,
  status TEXT NOT NULL, error TEXT, live INTEGER NOT NULL DEFAULT 0, UNIQUE (tenant, filename));
CREATE TABLE IF NOT EXISTS jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT, doc INTEGER NOT NULL, hash TEXT NOT NULL, status TEXT NOT NULL,
  worker TEXT, until REAL, due REAL NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, created REAL NOT NULL);
CREATE TABLE IF NOT EXISTS chunks (
  doc INTEGER NOT NULL, version INTEGER NOT NULL, position INTEGER NOT NULL, heading TEXT, content TEXT NOT NULL,
  vector TEXT NOT NULL, PRIMARY KEY (doc, version, position));
CREATE TABLE IF NOT EXISTS answers (
  id INTEGER PRIMARY KEY AUTOINCREMENT, tenant TEXT NOT NULL, at REAL NOT NULL, question TEXT NOT NULL,
  state TEXT NOT NULL, ms REAL NOT NULL, cost REAL NOT NULL, spans TEXT NOT NULL);
"""

class Store:
    def __init__(self, path: str = ":memory:"):
        self.db = sqlite3.connect(path, check_same_thread=False, isolation_level=None)
        self.db.row_factory = sqlite3.Row
        self.lock = threading.RLock()
        self.db.executescript(SCHEMA)

    @contextmanager
    def tx(self):
        with self.lock:
            self.db.execute("BEGIN IMMEDIATE")
            try:
                yield self.db
            except BaseException:
                self.db.execute("ROLLBACK")
                raise
            else:
                self.db.execute("COMMIT")

    def rows(self, sql: str, *values) -> list[dict]:
        with self.lock:
            return [dict(r) for r in self.db.execute(sql, values)]
```

Values always travel separately from the SQL, as `?`. Building the statement with an f-string lets a file named `x'); DROP TABLE documents; --` run its own SQL.
