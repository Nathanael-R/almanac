---
title: Talk through a pipe, and keep it clean
stage: The working program
file: transport.py
gives: A server that a desktop app can start and talk to
prod: The most common bug report for home-made MCP servers is "it connects and then dies". The cause is nearly always a `print` somewhere, whose text lands in the middle of the protocol.
deep: mcp
---
A desktop app starts your server as a program of its own. It writes one JSON message per line to the server's **standard input** and reads answers from its **standard output**. Nothing else may ever appear there.

So `print` is forbidden. Yet every library you use may print something. Catch it and send it to the log, which is what standard error is for.

```build
=== task
`serve(handle, lines, write, log)` passes every non-empty line to `handle` and writes each answer that is not `None`, followed by a line break. Whatever is **printed** while `handle` runs goes to `log`. If `handle` raises, log it and answer with a JSON-RPC error `-32603` and the id of the request, if it had one. Go on with the next line.
=== starter
import contextlib, io, json

def request_id(line: str):
    try:
        return json.loads(line).get("id")
    except (ValueError, AttributeError):
        return None

def serve(handle, lines, write, log) -> None:
    for line in lines:
        if not line.strip():
            continue
        noise = io.StringIO()
        try:
            with contextlib.nullcontext():
                reply = handle(line)
        except Exception as e:
            log(f"{type(e).__name__}: {e}\n")
            reply = json.dumps({"jsonrpc": "2.0", "id": request_id(line), "error": {"code": -32603, "message": "Internal error"}})
        if noise.getvalue():
            log(noise.getvalue())
        if True:
            write(reply + "\n")
=== lines
with contextlib.nullcontext(): :: A `print` inside a tool goes straight into the protocol, and the app on the other side stops with "invalid JSON".
if True: :: Notifications get no answer. Writing `None` confuses the other side.
=== check
One line in, one line out :: _serve(['{"id": 1}'], lambda l: "ok") == (["ok\n"], "")
Empty lines and notifications are silent :: _serve(["", "  ", "x"], lambda l: None) == ([], "")
A print goes to the log :: _serve(["x"], lambda l: (print("loading"), "ok")[1]) == (["ok\n"], "loading\n")
An accident is answered :: json.loads(_serve(['{"id": 7}'], lambda l: 1 / 0)[0][0])["error"]["code"] == -32603 and json.loads(_serve(['{"id": 7}'], lambda l: 1 / 0)[0][0])["id"] == 7
And it goes on afterwards :: len(_serve(["{}", '{"id": 2}'], lambda l: 1 / 0 if "2" in l else "ok")[0]) == 2
Works with the real server :: "Oslo" not in _serve(['{"jsonrpc": "2.0", "id": 1, "method": "tools/list"}'], make_server("w", TOOLS))[0][0]
=== helpers
from server import make_server
from weather import TOOLS
def _serve(ls, h): out, log = [], []; serve(h, ls, out.append, log.append); return out, "".join(log)
=== hint
`noise = io.StringIO()` for every line, and `log(noise.getvalue())` afterwards if it is not empty.
=== solution
import contextlib, io, json

def request_id(line: str):
    try:
        return json.loads(line).get("id")
    except (ValueError, AttributeError):
        return None

def serve(handle, lines, write, log) -> None:
    for line in lines:
        if not line.strip():
            continue
        noise = io.StringIO()
        try:
            with contextlib.redirect_stdout(noise):
                reply = handle(line)
        except Exception as e:
            log(f"{type(e).__name__}: {e}\n")
            reply = json.dumps({"jsonrpc": "2.0", "id": request_id(line), "error": {"code": -32603, "message": "Internal error"}})
        if noise.getvalue():
            log(noise.getvalue())
        if reply is not None:
            write(reply + "\n")
```
