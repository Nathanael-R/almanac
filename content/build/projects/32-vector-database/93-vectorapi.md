---
title: Give it an address
stage: The working program
file: api.py
gives: A database that any program can use over HTTP
prod: These routes mirror Qdrant and Pinecone deliberately: after building this thin HTTP layer, their REST API docs will read like a slightly larger version of your own code.
deep: vector-databases | python-and-services
---
Your vector database can now store points, build clusters, filter by metadata, and compact tombstones, all in Python. Wrapping it in an HTTP handler gives it an address on the network so any service, in any language, can upsert points and run searches with plain JSON requests.

At the API boundary, the most important job is being crisp and honest about caller mistakes. If a client sends a 3-number vector to an 8-dimensional index, asks for `k = 1000000`, or sends broken JSON, returning `400` with *"Your vector has 3 numbers, I need 2"* saves them an hour of debugging, whereas letting an unhandled exception turn into `500 Internal Server Error` makes them think your server is broken.

```build
=== task
`handle(db, method, path, raw)` returns `(status, dict)`. `PUT /points/ID` with `{"vector", "meta"}` → 200. `DELETE /points/ID` → 200, or 404. `POST /search` with `{"vector", "k", "where"}` → `{"hits": [{"id", "score", "meta"}]}`; `k` is 10 if missing, and must be 1 to 100. `POST /build` with `{"groups"}`, `POST /compact`, `GET /` with `{"points", "tail", "deleted"}`. A caller's mistake is 400 with a sentence. Anything else is 404.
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
