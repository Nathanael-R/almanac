---
title: A database that survives a restart
stage: One running service
file: store.py
node: store
gives: Documents, jobs and answers are still there after a crash
prod: You could move these tables to Postgres with pgvector as they are. The lock below would become `SELECT ... FOR UPDATE SKIP LOCKED`, and you'd use migrations to change the tables.
deep: architecture | reliability | python-and-services
---
Until now your parts have kept everything in lists and dictionaries. If the program ends, all of it is gone. A real service must be able to be stopped and started at any time. So everything that has to last goes into a [[database-schema|database]]. We use SQLite, which is part of Python and keeps everything in one file.

Five tables are enough. You know most of them already:

| Table | Contains | From lesson |
|---|---|---|
| `files` | the uploaded bytes | 1 and 2 |
| `documents` | name, owner, status, live version | 1 and 14 |
| `jobs` | the work still to do | 12 |
| `chunks` | the passages with their vectors | 5 and 7 |
| `answers` | every answer with its trace | 24 |

## All or nothing

The most important part is not the tables. It is the [[transaction]]. An upload writes a document and a job. If the program dies between the two, there is a document that says `pending` for ever, because nobody has a job for it. A transaction makes sure that both are written, or neither:

```python
import sqlite3

db = sqlite3.connect(":memory:", isolation_level=None)
db.execute("create table documents (name text)")
db.execute("BEGIN IMMEDIATE")
db.execute("insert into documents values ('handbook.txt')")
print("inside:", db.execute("select count(*) from documents").fetchone()[0])
db.execute("ROLLBACK")
print("after going back:", db.execute("select count(*) from documents").fetchone()[0])
```

```output
inside: 1
after going back: 0
```

`BEGIN` starts it, `COMMIT` makes everything valid, and `ROLLBACK` undoes everything. You want to write `with store.tx() as db:`, and the rest should happen by itself. You know the tool for this from the tracing lesson: `@contextmanager`, with `yield` in the middle.

## Rows as dictionaries

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.row_factory = sqlite3.Row
row = db.execute("select 1 as id, 'handbook.txt' as name").fetchone()
print(type(row).__name__, "->", dict(row))
```

```output
Row -> {'id': 1, 'name': 'handbook.txt'}
```

With plain dictionaries, the rest of your program never notices which database is behind it.

```predict
Q: An upload writes the row for the document. Before it writes the row for the job, the program dies. There was no transaction. What does the customer see tomorrow?
+ `pending`, for ever >> The document exists, but nobody has the job of processing it. No error, no message. With a transaction, neither would exist, and the customer would simply upload it again.
- An error, because the job is missing >> Nobody looks for a missing job. Things that never began do not report errors.
- The finished document >> Nobody has worked on it.
```

```build
=== task
1. `tx` takes the lock, runs `BEGIN IMMEDIATE`, and hands out `self.db`. If there is an error inside, it runs `ROLLBACK` and raises the error again. Otherwise it runs `COMMIT`.
2. `rows` takes the lock as well, and returns a list of plain dictionaries.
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
Put `with self.lock:` around everything. Then `BEGIN IMMEDIATE`, and `try: yield self.db`, `except BaseException:` with `ROLLBACK` and `raise`, and `else:` with `COMMIT`.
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

## What you have now

A memory that survives crashes and never contains half of something. The **lock** is there because a web server works with several threads, and they share this connection.

One rule for everything that follows: values are always passed separately, with `?` in the SQL. If you put them into the text yourself, a file called `x'); DROP TABLE documents; --` can run commands of its own. This is the well-known [[sql-injection|SQL injection]].

Now the first part moves into this database: the upload.
