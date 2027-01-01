---
title: Offer the database over HTTP
stage: The working program
file: api.py
gives: A database that any program can use over HTTP
prod: These routes are modelled on Qdrant and Pinecone. Their API docs should look familiar now.
deep: vector-databases | python-and-services
---
A database becomes really useful when other programs can use it, on other computers and in other languages. So it gets an address on the network. Programs send **HTTP** requests, just as a browser does.

## A request and an answer

A request consists of a **method**, a **path** and often a **body** in JSON. The answer has a status code and a body:

| Request | Meaning |
|---|---|
| `PUT /points/a` | save the point a |
| `DELETE /points/a` | delete it |
| `POST /search` | search |
| `POST /build`, `POST /compact` | maintenance |
| `GET /` | how are you? |

Qdrant and Pinecone have nearly the same paths.

The whole logic is one function, `handle`, that receives method, path and body, and returns the status and a dictionary. The part that deals with the network is separate. So you can test everything without a network:

```python
from api import handle
from database import Database

db = Database("demo.journal", 2)
print(handle(db, "PUT", "/points/a", b'{"vector": [1, 0], "meta": {"year": 2026}}'))
print(handle(db, "POST", "/search", b'{"vector": [0.9, 0.1]}'))
print(handle(db, "GET", "/nothing", b""))
db.journal.close()
```

```output
(200, {'saved': 'a'})
(200, {'hits': [{'id': 'a', 'score': 0.9939, 'meta': {'year': 2026}}]})
(404, {'error': 'Nothing lives at GET /nothing'})
```

## Whose mistake is it?

Status codes beginning with 4 mean "you did something wrong", and those with 5 "something is wrong with me". If a caller sends a vector of the wrong size, that is **their** mistake. The answer should be 400, with a sentence that helps them. If they get a 500 instead, they think your server is broken, and write to you.

So `handle` must catch the errors that wrong input can cause. Several kinds are possible, because JSON can contain anything:

```python
for body in [{}, {"vector": 5}, []]:
    try:
        print(len(body["vector"]))
    except (KeyError, TypeError) as e:
        print(type(e).__name__, "|", e)
```

```output
KeyError | 'vector'
TypeError | object of type 'int' has no len()
TypeError | list indices must be integers or slices, not str
```

## Set limits

`k` says how many results are wanted. Somebody will send `1000000`, by mistake or on purpose. Then your server copies the whole database into one answer, and everybody else waits. So allow 1 to 100.

```predict
Q: A program sends a vector with 3 numbers. Your database expects 2. Which answer is best?
- 500 Internal Server Error >> That says your server is broken, which is not true.
- 200 with an empty list >> The caller would believe that nothing fits, and would look for the mistake in the wrong place.
+ 400 "This database holds vectors of 2 numbers, got 3" >> It says whose mistake it is and how to repair it. That saves somebody an hour.
```

```build
=== task
Two lines in `handle` are wrong:

1. Refuse `k` if it is not a whole number (`isinstance(k, int)`) from 1 to 100.
2. At the end, catch the errors that wrong input causes: `ValueError`, `KeyError`, `TypeError` and `AttributeError`.
=== starter
import json
from urllib.parse import unquote

def handle(db, method: str, path: str, raw: bytes) -> tuple[int, dict]:
    try:
        body = json.loads(raw) if raw else {}
        if (method, path) == ("GET", "/"):
            return 200, {"points": len(db.at), "tail": len(db.ids) - db.covered, "deleted": len(db.dead)}
        if path.startswith("/points/") and len(path) > 8:
            id = unquote(path[8:])
            if method == "PUT":
                db.upsert(id, body["vector"], body.get("meta"))
                return 200, {"saved": id}
            if method == "DELETE":
                return (200, {"deleted": id}) if db.delete(id) else (404, {"error": f"No point called {id}"})
        if (method, path) == ("POST", "/search"):
            k = body.get("k", 10)
            if False:
                raise ValueError("k must be a whole number from 1 to 100")
            hits = db.search(body["vector"], k, body.get("where"))
            return 200, {"hits": [{"id": i, "score": s, "meta": m} for i, s, m in hits]}
        if (method, path) == ("POST", "/build"):
            if not 1 <= body["groups"] <= len(db.ids):
                raise ValueError(f"There are only {len(db.ids)} points")
            db.build(body["groups"])
            return 200, {"covered": db.covered}
        if (method, path) == ("POST", "/compact"):
            db.compact()
            return 200, {"points": len(db.at)}
        return 404, {"error": f"Nothing lives at {method} {path}"}
    except KeyError as e:
        return 400, {"error": f"The field {e} is missing"}
    except ZeroDivisionError as e:
        return 400, {"error": str(e)}
=== lines
if False: :: `k = 1000000` copies the whole database into one answer and blocks everybody else.
except ZeroDivisionError as e: :: A caller's typing mistake looks like a crash of your server.
=== check
Save and find :: _do(("PUT", "/points/a", {"vector": [1, 0], "meta": {"t": 1}}), ("POST", "/search", {"vector": [1, 0]}))[-1] == (200, {"hits": [{"id": "a", "score": 1.0, "meta": {"t": 1}}]})
Wrong size, said clearly :: _do(("PUT", "/points/a", {"vector": [1]}))[0][0] == 400 and "2 numbers" in _do(("PUT", "/points/a", {"vector": [1]}))[0][1]["error"]
Bad requests are 400 :: [_do(("POST", "/search", b))[0][0] for b in ({}, [], {"vector": [1, 0], "k": 0}, {"vector": [1, 0], "k": 10**6}, {"vector": "ab"}, b"{no")] == [400] * 6
Delete, then gone :: [r[0] for r in _do(("PUT", "/points/a", {"vector": [1, 0]}), ("DELETE", "/points/a", b""), ("DELETE", "/points/a", b""))] == [200, 200, 404]
Shows its state :: _do(("PUT", "/points/a", {"vector": [1, 0]}), ("GET", "/", b""))[-1] == (200, {"points": 1, "tail": 1, "deleted": 0})
Building needs enough points :: _do(("POST", "/build", {"groups": 5}))[0][0] == 400
Unknown path :: _do(("GET", "/nope", b""))[0][0] == 404
=== helpers
import os, tempfile
from database import Database
def _do(*calls):
    with tempfile.TemporaryDirectory() as t:
        db = Database(os.path.join(t, "db"), 2)
        try: return [handle(db, m, p, b if isinstance(b, bytes) else json.dumps(b).encode()) for m, p, b in calls]
        finally: db.journal.close()
=== hint
Read the JSON once at the top of the `try`: `body = json.loads(raw) if raw else {}`.
=== solution
import json
from urllib.parse import unquote

def handle(db, method: str, path: str, raw: bytes) -> tuple[int, dict]:
    try:
        body = json.loads(raw) if raw else {}
        if (method, path) == ("GET", "/"):
            return 200, {"points": len(db.at), "tail": len(db.ids) - db.covered, "deleted": len(db.dead)}
        if path.startswith("/points/") and len(path) > 8:
            id = unquote(path[8:])
            if method == "PUT":
                db.upsert(id, body["vector"], body.get("meta"))
                return 200, {"saved": id}
            if method == "DELETE":
                return (200, {"deleted": id}) if db.delete(id) else (404, {"error": f"No point called {id}"})
        if (method, path) == ("POST", "/search"):
            k = body.get("k", 10)
            if not isinstance(k, int) or not 1 <= k <= 100:
                raise ValueError("k must be a whole number from 1 to 100")
            hits = db.search(body["vector"], k, body.get("where"))
            return 200, {"hits": [{"id": i, "score": s, "meta": m} for i, s, m in hits]}
        if (method, path) == ("POST", "/build"):
            if not 1 <= body["groups"] <= len(db.ids):
                raise ValueError(f"There are only {len(db.ids)} points")
            db.build(body["groups"])
            return 200, {"covered": db.covered}
        if (method, path) == ("POST", "/compact"):
            db.compact()
            return 200, {"points": len(db.at)}
        return 404, {"error": f"Nothing lives at {method} {path}"}
    except KeyError as e:
        return 400, {"error": f"The field {e} is missing"}
    except (ValueError, KeyError, TypeError, AttributeError) as e:
        return 400, {"error": str(e)}
```

## What you have built

A vector database: exact and approximate search, filters, changes, a journal, and an address on the network. If somebody mentions `ivfflat`, `ef_search` or compaction from now on, you know what is meant, because you have written it.

In this project you compared a fast search with an exact one and got a number, the recall. The next project, **An evaluation lab**, takes the same step for a whole AI feature: how do you know that a new version is really better?
