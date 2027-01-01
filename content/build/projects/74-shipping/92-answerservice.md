---
title: The service: put the parts together
stage: Out to the users
file: service.py
gives: A web service that a platform can start, watch and stop
prod: Look at `handle`. It doesn't know anything about HTTP, so you can call it straight from a test. The part that does speak HTTP is small enough that there isn't much to go wrong.
deep: python-and-services | reliability
---
All the parts come together in `App`. It has three addresses:

| Address | Uses | From lesson |
|---|---|---|
| `/healthz` | `alive` | 3 |
| `/readyz` | `ready` | 3 |
| `/answer` | `Drain`, `Claude`, the database | 2, 4 and 5 |

## No web server in sight

`handle` gets the method, the address and the content, and returns a number and a dictionary. It knows nothing about the internet. So you can call it in a test like any other function:

```python
import sqlite3
from appconfig import load_config
from service import App
from world import FakeClient

app = App(load_config({}), FakeClient(), sqlite3.connect(":memory:"))
print(app.handle("GET", "/healthz", None))
print(app.handle("POST", "/answer", {"question": "How do I ask for vacation?"}))
print(app.handle("POST", "/answer", {}))
```

```output
(200, {'status': 'alive'})
(200, {'answer': 'Ask for vacation in the HR portal, two weeks ahead.'})
(400, {'error': 'Please send a question.'})
```

The part that really speaks with the network is in `serve`, and it is so short that hardly anything can go wrong there.

## In, and always out again

Each request goes in through `drain.enter()`, and must go out through `drain.leave()`. Also if something breaks in between. For this, there is `finally`. It runs in every case, even after a `return`:

```python
def handle(broken):
    try:
        if broken:
            raise RuntimeError("oops")
        return "answer"
    except Exception:
        return "sorry"
    finally:
        print("leave")

print(handle(False))
print(handle(True))
```

```output
leave
answer
leave
sorry
```

If you forget it once, the counter stays at 1 for ever, and every shutdown waits the full 25 seconds for somebody who left long ago.

## What does a stranger see?

```predict
Q: Something breaks inside. The answer to the customer is: `KeyError('api_key') in line 41 of service.py`. What is wrong with this?
- Nothing, it helps when looking for the mistake >> It helps you. Is it you who is reading it?
+ Customers cannot do anything with it, and attackers can >> Outside there is a friendly sentence, and inside, the details are in the log. Both get what they need.
- It is too short >> For the log, yes. For the customer, it is far too much.
```

```build
=== task
Two mistakes are in `handle`:

1. After an error, the customer sees the details. Return a friendly text that says nothing about the inside. The details are already in `self.log`.
2. `leave()` runs only after a very special error. It must run in every case.
=== starter
import json
from drain import Drain
from health import alive, ready
from migrations import migrate
from provider import Claude

STEPS = [["CREATE TABLE answers (id INTEGER PRIMARY KEY, question TEXT, answer TEXT)"],
         ["ALTER TABLE answers ADD COLUMN tokens INTEGER"]]
SYSTEM = "You answer questions about our company in one or two sentences. If you do not know, say so."

class App:
    def __init__(self, config, client, db):
        self.model = Claude(client, config.model, config.max_tokens)
        self.db, self.drain, self.log = db, Drain(), []
        migrate(db, STEPS)

    def handle(self, method: str, path: str, body) -> tuple[int, dict]:
        if path == "/healthz":
            return alive()
        if path == "/readyz":
            return ready({"database": lambda: self.db.execute("SELECT 1").fetchone()}, self.drain.stopping)
        if (method, path) == ("POST", "/answer"):
            if not self.drain.enter():
                return 503, {"error": "This server is stopping. Please try again."}
            try:
                return self._answer(body)
            except Exception as problem:
                self.log.append(repr(problem))
                return 500, {"error": repr(problem)}
            except KeyboardInterrupt:
                self.drain.leave()
        return 404, {"error": "There is nothing here."}

    def _answer(self, body) -> tuple[int, dict]:
        question = str((body or {}).get("question", "")).strip()
        if not question:
            return 400, {"error": "Please send a question."}
        got = self.model.ask(SYSTEM, question)
        if not got["ok"]:
            self.log.append(f"model: {got['why']}")
            return 502, {"error": "I could not finish this answer. Please ask in another way."}
        with self.db:
            self.db.execute("INSERT INTO answers (question, answer, tokens) VALUES (?, ?, ?)", (question, got["text"], got["tokens"]))
        return 200, {"answer": got["text"]}

def serve(app: App, port: int = 8080) -> None:
    import signal
    import threading
    from http.server import BaseHTTPRequestHandler, HTTPServer

    class Handler(BaseHTTPRequestHandler):
        def reply(self, method):
            size = min(int(self.headers.get("content-length") or 0), 100_000)
            try:
                body = json.loads(self.rfile.read(size) or b"{}")
            except ValueError:
                body = {}
            status, data = app.handle(method, self.path, body if isinstance(body, dict) else {})
            out = json.dumps(data).encode()
            self.send_response(status)
            self.send_header("content-type", "application/json")
            self.send_header("content-length", str(len(out)))
            self.end_headers()
            self.wfile.write(out)

        def do_GET(self):
            self.reply("GET")

        def do_POST(self):
            self.reply("POST")

    server = HTTPServer(("0.0.0.0", port), Handler)

    def leave(*_):
        app.drain.stop()
        threading.Thread(target=lambda: (app.drain.wait(25), server.shutdown())).start()

    signal.signal(signal.SIGTERM, leave)
    signal.signal(signal.SIGINT, leave)
    print(f"Answers on http://127.0.0.1:{port}/answer   stop with Ctrl+C")
    server.serve_forever()
=== lines
except KeyboardInterrupt: :: The counter only goes down for one rare error. Use `finally`: it runs after success and after every failure.
return 500, {"error": repr(problem)} :: The customer sees the inside of your program. Put the details into the log only.
=== check
Answers :: _a().handle("POST", "/answer", {"question": "How do I ask for vacation?"})[1]["answer"].startswith("Ask for vacation")
Asks for a question :: _a().handle("POST", "/answer", {})[0] == 400
Health and readiness :: _a().handle("GET", "/healthz", None)[0] == 200 and _a().handle("GET", "/readyz", None)[0] == 200
Stopping turns away new ones :: _stopping() == (503, 503, 200)
A cut answer is not sent :: _a("max_tokens").handle("POST", "/answer", {"question": "vacation?"})[0] == 502
Errors stay inside :: _crash() == (500, True, True) :: no details in the reply
The counter returns to zero :: _zero() == 0 :: `finally:`
Keeps a record :: _stored() == [("vacation?", True)]
Unknown address :: _a().handle("GET", "/admin", None)[0] == 404
=== helpers
import sqlite3
from world import FakeClient
from appconfig import load_config
def _a(stop="end_turn"): return App(load_config({}), FakeClient(stop), sqlite3.connect(":memory:"))
def _stopping(): a = _a(); a.drain.stop(); return a.handle("POST", "/answer", {"question": "x"})[0], a.handle("GET", "/readyz", None)[0], a.handle("GET", "/healthz", None)[0]
def _broken():
    a = _a()
    def ask(*_): raise RuntimeError("secret detail")
    a.model.ask = ask; return a
def _crash(): a = _broken(); s, b = a.handle("POST", "/answer", {"question": "x"}); return s, "secret" not in str(b), "secret" in str(a.log)
def _zero(): a = _broken(); a.handle("POST", "/answer", {"question": "x"}); b = _a(); b.handle("POST", "/answer", {"question": "x"}); return a.drain.running + b.drain.running
def _stored(): a = _a(); a.handle("POST", "/answer", {"question": "vacation?"}); return [(q, t > 0) for q, t in a.db.execute("SELECT question, tokens FROM answers")]
=== hint
`finally:` before `self.drain.leave()`, and a fixed friendly text for the 500.
=== solution
import json
from drain import Drain
from health import alive, ready
from migrations import migrate
from provider import Claude

STEPS = [["CREATE TABLE answers (id INTEGER PRIMARY KEY, question TEXT, answer TEXT)"],
         ["ALTER TABLE answers ADD COLUMN tokens INTEGER"]]
SYSTEM = "You answer questions about our company in one or two sentences. If you do not know, say so."

class App:
    def __init__(self, config, client, db):
        self.model = Claude(client, config.model, config.max_tokens)
        self.db, self.drain, self.log = db, Drain(), []
        migrate(db, STEPS)

    def handle(self, method: str, path: str, body) -> tuple[int, dict]:
        if path == "/healthz":
            return alive()
        if path == "/readyz":
            return ready({"database": lambda: self.db.execute("SELECT 1").fetchone()}, self.drain.stopping)
        if (method, path) == ("POST", "/answer"):
            if not self.drain.enter():
                return 503, {"error": "This server is stopping. Please try again."}
            try:
                return self._answer(body)
            except Exception as problem:
                self.log.append(repr(problem))
                return 500, {"error": "Something went wrong. We have been told."}
            finally:
                self.drain.leave()
        return 404, {"error": "There is nothing here."}

    def _answer(self, body) -> tuple[int, dict]:
        question = str((body or {}).get("question", "")).strip()
        if not question:
            return 400, {"error": "Please send a question."}
        got = self.model.ask(SYSTEM, question)
        if not got["ok"]:
            self.log.append(f"model: {got['why']}")
            return 502, {"error": "I could not finish this answer. Please ask in another way."}
        with self.db:
            self.db.execute("INSERT INTO answers (question, answer, tokens) VALUES (?, ?, ?)", (question, got["text"], got["tokens"]))
        return 200, {"answer": got["text"]}

def serve(app: App, port: int = 8080) -> None:
    import signal
    import threading
    from http.server import BaseHTTPRequestHandler, HTTPServer

    class Handler(BaseHTTPRequestHandler):
        def reply(self, method):
            size = min(int(self.headers.get("content-length") or 0), 100_000)
            try:
                body = json.loads(self.rfile.read(size) or b"{}")
            except ValueError:
                body = {}
            status, data = app.handle(method, self.path, body if isinstance(body, dict) else {})
            out = json.dumps(data).encode()
            self.send_response(status)
            self.send_header("content-type", "application/json")
            self.send_header("content-length", str(len(out)))
            self.end_headers()
            self.wfile.write(out)

        def do_GET(self):
            self.reply("GET")

        def do_POST(self):
            self.reply("POST")

    server = HTTPServer(("0.0.0.0", port), Handler)

    def leave(*_):
        app.drain.stop()
        threading.Thread(target=lambda: (app.drain.wait(25), server.shutdown())).start()

    signal.signal(signal.SIGTERM, leave)
    signal.signal(signal.SIGINT, leave)
    print(f"Answers on http://127.0.0.1:{port}/answer   stop with Ctrl+C")
    server.serve_forever()
```

## What you have now

A service that a platform can start, watch and stop. If something breaks, the customer gets a decent sentence, and you get the details.

Version 1.4 is running. Tomorrow comes 1.5.
