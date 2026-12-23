---
title: A worker you can kill at any time
stage: One running service
file: indexer.py
node: worker
gives: Uploads become searchable by themselves, even through crashes and outages
prod: Run several of these as their own deployment, apart from the web servers. Watch the age of the oldest waiting job. That number tells you when to add workers.
deep: architecture | reliability | orchestration
---
You have written all the pieces: `make_chunks`, `embed_chunks`, `claim`, `finish`, `next_step`. This file is the loop that joins them, and its value is in what happens when something goes wrong in between.

The slow part, asking the embedding service, happens **outside** a transaction. A transaction that waits for a network call blocks everybody else.

```predict
Q: Worker A stalls for a minute. Its [[lease]] runs out and worker B indexes the document. Then A wakes up and wants to save. What must happen?
- A saves too. It did the same work, so nothing is lost >> A may hold an older version, and then it replaces the new passages with old ones. This happens rarely and is nearly impossible to find.
+ A notices the job is no longer its own and throws its work away >> `finish` returns `False`. The check and the save are in one transaction, so nothing can slip in between.
```

```build
=== task
`work_once` does one job and returns what happened: `idle`, `ready`, `lost`, `outdated`, `retry` or `dead`. `take` claims a job that is due and saves the claim. A job that was tried 5 times and never finished is dead. `index` cuts and embeds, then in **one** transaction: is the job still ours (else `lost`)? Is this still the newest content (else `outdated`)? Save the chunks under version = job id, make it live, delete older versions. On an error, `next_step` decides between a later try and `failed`.
=== starter
import json
from embedder import embed_chunks
from jobs import claim, finish
from retries import next_step
from sections import make_chunks

LEASE, MOST = 60, 5

class NoText(Exception):
    status = 422

def give_up(db, job: int, doc: int, why: str):
    db.execute("UPDATE jobs SET status = 'dead' WHERE id = ?", (job,))
    db.execute("UPDATE documents SET status = 'failed', error = ? WHERE id = ?", (why, doc))

def take(store, worker: str, now: float) -> dict | None:
    job = claim(store.rows("SELECT * FROM jobs WHERE status IN ('pending', 'processing') AND due <= ?", now), worker, now, LEASE)
    return job

def index(store, job: dict, embed_batch) -> str:
    content = store.rows("SELECT content FROM files WHERE hash = ?", job["hash"])[0]["content"]
    chunks = make_chunks(str(job["doc"]), content.decode())
    vectors = embed_chunks([c["content"] for c in chunks], embed_batch, {})
    with store.tx() as db:
        db.execute("DELETE FROM chunks WHERE doc = ?", (job["doc"],))
        db.executemany("INSERT INTO chunks VALUES (?, ?, ?, ?, ?, ?)",
                       [(job["doc"], job["id"], c["position"], c["heading"], c["content"], json.dumps(v)) for c, v in zip(chunks, vectors)])
        db.execute("UPDATE documents SET status = 'ready', live = ? WHERE id = ?", (job["id"], job["doc"]))
        db.execute("UPDATE jobs SET status = 'completed' WHERE id = ?", (job["id"],))
    return "ready"

def work_once(store, worker: str, clock, embed_batch) -> str:
    job = take(store, worker, clock())
    if not job:
        return "idle"
    return index(store, job, embed_batch)
=== lines
return job :: The claim lives only in this process. Another worker sees `pending` and takes the same job. Read, claim and `UPDATE` in one transaction.
[0]["content"] :: The document may have been deleted since. Then there is no file, and nothing to do.
with store.tx() as db: :: Saves without asking. First read the job again and call `finish` on it. Then compare the document's hash with the job's.
return index(store, job, embed_batch) :: One timeout and the job is stuck until its lease ends. Catch the error, and use its `status` if it has one, else 500.
=== check
A document becomes searchable :: _ready() == ("ready", "ready", True)
Nothing to do :: work_once(_new(b"")[0], "w", lambda: -5, toolkit_embed) == "idle"
A claim is visible to others :: _claimed() == (True, None)
A dead worker's job is taken over :: _takeover() == "ready"
A late worker saves nothing :: _late() == ("lost", 1)
A newer upload wins :: _newer() == ["outdated", "ready"]
Old passages are replaced together :: _swap() == 1
A busy service means later, not never :: _busy() == ("retry", "idle", "ready")
A file without text fails at once, and says why :: _empty() == ("dead", "failed", True)
A job that kills every worker is stopped :: _poison() == ("idle", "failed")
Deleted while waiting :: _deleted() == "idle"
=== helpers
import toolkit
from store import Store
from intake import upload, remove
TEXT = b"LEAVE POLICY\n\nEmployees receive 25 days of leave each year."
def toolkit_embed(ts): return [toolkit.embed(t) for t in ts]
def _new(text=TEXT): s = Store(); return s, upload(s, "acme", "a.txt", text, 0)[1]["id"]
def _doc(s): return s.rows("SELECT * FROM documents")[0]
def _ready(): s, d = _new(); r = work_once(s, "w", lambda: 1, toolkit_embed); return r, _doc(s)["status"], len(s.rows("SELECT * FROM chunks WHERE version = ?", _doc(s)["live"])) > 0
def _claimed(): s, d = _new(); return take(s, "a", 1) is not None, take(s, "b", 2)
def _takeover(): s, d = _new(); take(s, "a", 1); return work_once(s, "b", lambda: 100, toolkit_embed)
def _late(): s, d = _new(); j = take(s, "a", 1); work_once(s, "b", lambda: 100, toolkit_embed); return index(s, j, toolkit_embed), len({c["version"] for c in s.rows("SELECT * FROM chunks")})
def _newer(): s, d = _new(); upload(s, "acme", "a.txt", TEXT + b" Ask early.", 1); return [work_once(s, "w", lambda: 2, toolkit_embed) for _ in range(2)]
def _swap(): s, d = _new(); work_once(s, "w", lambda: 1, toolkit_embed); upload(s, "acme", "a.txt", TEXT + b" Ask early.", 2); work_once(s, "w", lambda: 3, toolkit_embed); return len({c["version"] for c in s.rows("SELECT * FROM chunks")})
class _Busy(Exception): status = 429
def _raise(ts): raise _Busy("slow down")
def _busy(): s, d = _new(); return work_once(s, "w", lambda: 1, _raise), work_once(s, "w", lambda: 1, toolkit_embed), work_once(s, "w", lambda: 99, toolkit_embed)
def _empty(): s, d = _new(b"  \n "); r = work_once(s, "w", lambda: 1, toolkit_embed); return r, _doc(s)["status"], bool(_doc(s)["error"])
def _poison(): s, d = _new(); [take(s, "w", t * 100) for t in range(1, 6)]; return work_once(s, "w", lambda: 9999, toolkit_embed), _doc(s)["status"]
def _deleted(): s, d = _new(); remove(s, "acme", d); return work_once(s, "w", lambda: 1, toolkit_embed)
=== hint
In `take`: first find jobs with `status = 'processing' AND until < now AND attempts >= 5` and `give_up` on them. After an error, change the job only `WHERE id = ? AND worker = ?`: you may have lost it meanwhile.
=== solution
import json
from embedder import embed_chunks
from jobs import claim, finish
from retries import next_step
from sections import make_chunks

LEASE, MOST = 60, 5

class NoText(Exception):
    status = 422

def give_up(db, job: int, doc: int, why: str):
    db.execute("UPDATE jobs SET status = 'dead' WHERE id = ?", (job,))
    db.execute("UPDATE documents SET status = 'failed', error = ? WHERE id = ?", (why, doc))

def take(store, worker: str, now: float) -> dict | None:
    with store.tx() as db:
        for j in store.rows("SELECT * FROM jobs WHERE status = 'processing' AND until < ? AND attempts >= ?", now, MOST):
            give_up(db, j["id"], j["doc"], "Every worker that tried this file stopped")
        job = claim(store.rows("SELECT * FROM jobs WHERE status IN ('pending', 'processing') AND due <= ?", now), worker, now, LEASE)
        if job:
            db.execute("UPDATE jobs SET status = 'processing', worker = ?, until = ?, attempts = ? WHERE id = ?",
                       (worker, job["until"], job["attempts"], job["id"]))
        return job

def index(store, job: dict, embed_batch) -> str:
    found = store.rows("SELECT content FROM files WHERE hash = ?", job["hash"])
    chunks = make_chunks(str(job["doc"]), found[0]["content"].decode()) if found else []
    if found and not chunks:
        raise NoText("The file has no text")
    vectors = embed_chunks([c["content"] for c in chunks], embed_batch, {})
    with store.tx() as db:
        now = store.rows("SELECT * FROM jobs WHERE id = ?", job["id"])
        if not now or not finish(now[0], job["worker"]):
            return "lost"
        db.execute("UPDATE jobs SET status = 'completed' WHERE id = ?", (job["id"],))
        doc = store.rows("SELECT hash FROM documents WHERE id = ?", job["doc"])
        if not found or not doc or doc[0]["hash"] != job["hash"]:
            return "outdated"
        db.executemany("INSERT INTO chunks VALUES (?, ?, ?, ?, ?, ?)",
                       [(job["doc"], job["id"], c["position"], c["heading"], c["content"], json.dumps(v)) for c, v in zip(chunks, vectors)])
        db.execute("UPDATE documents SET status = 'ready', live = ? WHERE id = ?", (job["id"], job["doc"]))
        db.execute("DELETE FROM chunks WHERE doc = ? AND version <> ?", (job["doc"], job["id"]))
    return "ready"

def work_once(store, worker: str, clock, embed_batch) -> str:
    job = take(store, worker, clock())
    if not job:
        return "idle"
    try:
        return index(store, job, embed_batch)
    except Exception as e:
        verdict, wait = next_step(getattr(e, "status", 500), job["attempts"], most=MOST)
        with store.tx() as db:
            if not store.rows("SELECT 1 FROM jobs WHERE id = ? AND worker = ? AND status = 'processing'", job["id"], worker):
                return "lost"
            if verdict == "dead":
                give_up(db, job["id"], job["doc"], str(e))
            else:
                db.execute("UPDATE jobs SET status = 'pending', due = ? WHERE id = ?", (clock() + max(wait, 1), job["id"]))
        return verdict
```

```play What the worker does when things go wrong
look :: Every situation ends well except one. Which one ends with `failed`, and why is that right?
pick what = fine:Nothing goes wrong, crash:A worker dies halfway, busy:Embedding is overloaded, empty:The file has no text :: While indexing
===
from store import Store
from intake import upload
from indexer import work_once, take
import toolkit, view
s, now, log = Store(), [0.0], []
upload(s, "acme", "leave.txt", b" " if what == "empty" else toolkit.HANDBOOK.encode(), 0)
class Busy(Exception): status = 429
tries = [0]
def embed(ts):
    tries[0] += 1
    if what == "busy" and tries[0] < 3: raise Busy("slow down")
    return [toolkit.embed(t) for t in ts]
if what == "crash":
    take(s, "worker A", 0); log.append((0, "worker A", "takes the job, then dies", "processing"))
for t in range(1, 200):
    now[0] = t
    r = work_once(s, "worker B", lambda: now[0], embed)
    if r != "idle": log.append((t, "worker B", {"ready": "finishes it", "retry": "is told to wait", "dead": "gives up"}.get(r, r), s.rows("SELECT status FROM documents")[0]["status"]))
view.table(["Second", "Who", "What happens", "The customer sees"], log)
```
