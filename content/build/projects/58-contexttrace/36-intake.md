---
title: Upload, replace and delete documents
stage: One running service
file: intake.py
node: upload
gives: Uploading, replacing and deleting a document, each safe to repeat
prod: You don't want large files going through your own server. Give the browser a presigned URL, let it upload straight to S3, and have it tell you when it's done.
deep: architecture | security | reliability
---
In lesson 1 you wrote `accept_upload`, which decides what to do with a file. It still does that. But real customers do more than upload new files:

| What happens | What should happen |
|---|---|
| the same file again | nothing, answer with 200 |
| the same **name**, new content | a new version of the same document |
| the same content after a failure | try again |
| delete | remove everything: row, passages, jobs, file |

The second case is the most important. If the new handbook became a second document, the assistant would find both, and quote the old one half of the time.

## Insert or update, in one statement

"If it exists, change it, otherwise create it" sounds like two steps. But between two steps, another request can slip in. SQL can do both at once, if the table has a `UNIQUE` rule:

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.execute("create table documents (id integer primary key, tenant text, name text, hash text, unique (tenant, name))")
sql = """insert into documents (tenant, name, hash) values (?, ?, ?)
on conflict (tenant, name) do update set hash = excluded.hash returning id"""
print("id", db.execute(sql, ("acme", "handbook.txt", "v1")).fetchone()[0])
print("id", db.execute(sql, ("acme", "handbook.txt", "v2")).fetchone()[0])
print(db.execute("select * from documents").fetchall())
```

```output
id 1
id 1
[(1, 'acme', 'handbook.txt', 'v2')]
```

The document keeps its number, and only the content changes. `excluded` means the values that should have been inserted.

## Whose document is it?

`DELETE ... WHERE id = ?` has a hole. Numbers are easy to guess, and anyone could delete the documents of others. So always ask for the owner as well. `rowcount` tells you whether anything was found:

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.execute("create table documents (id integer, tenant text)")
db.execute("insert into documents values (1, 'acme')")
print(db.execute("delete from documents where id = ? and tenant = ?", (1, "globex")).rowcount)
print(db.execute("delete from documents where id = ? and tenant = ?", (1, "acme")).rowcount)
```

```output
0
1
```

```predict
Q: `handbook.txt` is replaced. It takes a minute until the new version is searchable. What should people get in this minute?
+ Answers from the old version >> A slightly old answer is better than "I could not find that". So the upload leaves the old passages alone. They are replaced when the new ones are ready.
- Nothing, because the old version is wrong >> Then every update is a small outage. And if something fails, it does not end.
- An error message >> Nobody has made a mistake.
```

```build
=== task
In `upload`:

1. More than `LARGEST` bytes: return 413 with a `detail`.
2. Look only at documents with the same tenant **and** file name, and leave out those that have `failed`. Give them to `accept_upload` as `known`.
3. With 201, save the document (insert or update), the file and a pending job, all in **one** transaction.

In `remove`: delete the document only if it belongs to the tenant, and return `False` if there is none. Then delete its chunks and jobs, and all files that no document uses any more.
=== starter
from store import Store
from uploads import accept_upload, fingerprint

LARGEST = 1_000_000

def upload(store: Store, tenant: str, filename: str, content: bytes, now: float):
    known = {d["hash"]: d for d in store.rows("SELECT * FROM documents")}
    status, body = accept_upload(known, filename, content)
    if status != 201:
        return status, body
    with store.tx() as db:
        doc = db.execute("INSERT INTO documents (tenant, filename, hash, status) VALUES (?, ?, ?, 'pending') RETURNING id",
                         (tenant, filename, fingerprint(content))).fetchone()[0]
    with store.tx() as db:
        db.execute("INSERT INTO jobs (doc, hash, status, due, created) VALUES (?, ?, 'pending', ?, ?)",
                   (doc, fingerprint(content), now, now))
    return 201, {"id": doc, "filename": filename, "status": "pending"}

def remove(store: Store, tenant: str, doc: int) -> bool:
    with store.tx() as db:
        db.execute("DELETE FROM documents WHERE id = ?", (doc,))
    return True
=== lines
SELECT * FROM documents" :: Looks at every customer's documents. If Globex has the same file, Acme is told "you already have it", and learns something about Globex.
RETURNING id :: Fails when the name exists. Add `ON CONFLICT (tenant, filename) DO UPDATE SET ...` before it, and one statement does both.
with store.tx() as db: :: Two transactions. A crash between them is the `pending` that never ends. Use one, and do the lookup inside it too.
WHERE id = ? :: Any customer can delete any document by guessing a number. Always ask for the tenant too.
=== check
A new document gets a job :: _up() == (201, "pending", 1)
The same upload twice makes one job :: _again() == (200, 1)
Another tenant with the same file is not told :: _other() == 201
A new version keeps its id :: _version() == (201, True, 1, 2)
The old passages stay while the new version waits :: _old_stays() == 1
A failed document can be sent again :: _failed() == (201, "pending")
Too large :: upload(Store(), "acme", "a.txt", b"x" * 1_000_001, 0)[0] == 413
Wrong type leaves nothing behind :: _wrong() == (415, 0)
Deleting removes every trace :: _gone() == (True, 0, 0, 0, 0)
Nobody deletes another tenant's document :: _theft() == (False, 1)
=== helpers
def _n(s, t): return s.rows(f"SELECT COUNT(*) AS n FROM {t}")[0]["n"]
def _s(): s = Store(); _r = upload(s, "acme", "a.txt", b"hello", 1); return s, _r
def _up(): s, (c, b) = _s(); return c, b["status"], _n(s, "jobs")
def _again(): s, _ = _s(); return upload(s, "acme", "a.txt", b"hello", 2)[0], _n(s, "jobs")
def _other(): s, _ = _s(); return upload(s, "globex", "a.txt", b"hello", 2)[0]
def _version(): s, (_, b) = _s(); c, b2 = upload(s, "acme", "a.txt", b"new", 2); return c, b["id"] == b2["id"], _n(s, "documents"), _n(s, "jobs")
def _chunk(s, d): s.db.execute("INSERT INTO chunks VALUES (?, 1, 0, NULL, 'x', '[]')", (d,))
def _old_stays(): s, (_, b) = _s(); _chunk(s, b["id"]); upload(s, "acme", "a.txt", b"new", 2); return _n(s, "chunks")
def _failed(): s, _ = _s(); s.db.execute("UPDATE documents SET status = 'failed'"); c, b = upload(s, "acme", "a.txt", b"hello", 2); return c, b["status"]
def _wrong(): s = Store(); return upload(s, "acme", "a.exe", b"x", 1)[0], _n(s, "documents") + _n(s, "files")
def _gone(): s, (_, b) = _s(); _chunk(s, b["id"]); return remove(s, "acme", b["id"]), _n(s, "documents"), _n(s, "chunks"), _n(s, "jobs"), _n(s, "files")
def _theft(): s, (_, b) = _s(); return remove(s, "globex", b["id"]), _n(s, "documents")
=== hint
Look the document up with tenant **and** filename. `known` holds it only if its status is not `failed`. In `remove`, read `cursor.rowcount` after deleting the document: 0 means it was not theirs.
=== solution
from store import Store
from uploads import accept_upload, fingerprint

LARGEST = 1_000_000

def upload(store: Store, tenant: str, filename: str, content: bytes, now: float):
    if len(content) > LARGEST:
        return 413, {"detail": f"At most {LARGEST} bytes"}
    key = fingerprint(content)
    with store.tx() as db:
        same = store.rows("SELECT id, filename, status, hash FROM documents WHERE tenant = ? AND filename = ?", tenant, filename)
        known = {d["hash"]: {k: d[k] for k in ("id", "filename", "status")} for d in same if d["status"] != "failed"}
        status, body = accept_upload(known, filename, content)
        if status != 201:
            return status, body
        doc = db.execute(
            "INSERT INTO documents (tenant, filename, hash, status) VALUES (?, ?, ?, 'pending') "
            "ON CONFLICT (tenant, filename) DO UPDATE SET hash = excluded.hash, status = 'pending', error = NULL RETURNING id",
            (tenant, filename, key)).fetchone()[0]
        db.execute("INSERT OR IGNORE INTO files VALUES (?, ?)", (key, content))
        db.execute("INSERT INTO jobs (doc, hash, status, due, created) VALUES (?, ?, 'pending', ?, ?)", (doc, key, now, now))
    return 201, {"id": doc, "filename": filename, "status": "pending"}

def remove(store: Store, tenant: str, doc: int) -> bool:
    with store.tx() as db:
        if not db.execute("DELETE FROM documents WHERE id = ? AND tenant = ?", (doc, tenant)).rowcount:
            return False
        db.execute("DELETE FROM chunks WHERE doc = ?", (doc,))
        db.execute("DELETE FROM jobs WHERE doc = ?", (doc,))
        db.execute("DELETE FROM files WHERE hash NOT IN (SELECT hash FROM documents)")
    return True
```

## What you have now

Documents can come, change and go, and each of these actions may be repeated. Deleting is a promise, often one required by law. The passages are copies too, and they go with the document. (Stored answers are copies as well. You will see in lesson 38 how they become invalid.)

For each upload, there is now a job in the database, waiting for a worker.
