---
title: Transport: talk through standard input and output
stage: The working program
file: transport.py
gives: A server that a desktop app can start and talk to
prod: "It connects and then dies" is a common complaint about home-made MCP servers. Look for a `print` first. Its text goes out in the middle of the protocol messages and breaks them.
deep: mcp
---
How does a desktop app talk to a server on the same computer? It needs no network. It starts the server as a program and uses the connections every program has: it writes to its **standard input**, and reads from its **standard output**. One line is one message. This way is called **stdio**.

## The most common mistake

Standard output is also the place where `print` writes. So a harmless `print("loading...")` lands in the middle of the protocol. The app expects JSON, reads "loading...", and gives up. "It connects and then dies" is a frequent complaint, and nearly always this is the reason.

You can remove your own `print` calls. But the libraries you use may print something too. So catch everything that is printed while a message is being handled:

```python
import contextlib, io

noise = io.StringIO()
with contextlib.redirect_stdout(noise):
    print("loading...")
    answer = 2 + 3
print("answer:", answer)
print("caught:", repr(noise.getvalue()))
```

```output
answer: 5
caught: 'loading...\n'
```

Inside the `with` block, `print` writes into `noise`. Afterwards everything is as before. What was caught goes to the log. For that there is a third connection, **standard error**, which the app does not read as a message.

## One error must not end everything

If something in the server fails unexpectedly, the next message must still be answered. So catch the exception, write it to the log, and reply with the code -32603, "internal error". The sender is waiting for an answer with its id.

And one more thing: `handle` returns `None` for notifications. Then nothing is written. Without the check, this would happen:

```python
reply = None
print(f"{reply}")
```

```output
None
```

The word "None" would be sent to the app as if it were a message.

```predict
Q: Why does the text of an unexpected exception go into the log, and not into the answer?
- Because it is too long >> The length is not the problem.
+ It is of no use to the other side, and may reveal details of your system >> The app only needs to know that it did not work. You need the details, and you read the log.
- Because JSON-RPC forbids texts >> There is a field for a message. It just says "Internal error".
```

```build
=== task
Two lines in `serve` are wrong:

1. Redirect everything that is printed into `noise` while `handle` runs.
2. Write only answers that are not `None`.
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

## What you have now

A server that a real app can start. The lines come from anywhere: in the finished program from standard input, and in a test from a list.

To try it, though, you need the other side. You could use Claude Desktop, but writing it yourself teaches you more.
