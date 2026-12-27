---
title: A letter with a number on it
stage: The parts that do the work
file: rpc.py
gives: Requests and replies that find each other again
prod: JSON-RPC 2.0 has been around since 2010, and your code editor uses it to talk to its language tools. The error codes are standard, so `-32601` means "method not found" wherever you see it.
deep: mcp#What travels over the wire
---
**What is [[mcp]]?** An agreement on how an assistant and a tool provider talk. Without it, connecting 5 assistants to 20 systems takes 100 integrations. With it, 25.

Underneath is [[json-rpc]]: a request has a method, parameters and an **id**. The reply carries the same id, so replies may arrive in any order. A message *without* an id is a **notification**, and gets no reply at all.

```build
=== task
`handle` receives one line of text and a dictionary of methods. Return the reply as text, or `None` for a notification. Errors: broken JSON → -32700, unknown method → -32601, the method raised `ValueError` → -32602.
=== starter
import json

def handle(line: str, methods: dict) -> str | None:
    msg = json.loads(line)
    result = methods[msg["method"]](msg.get("params", {}))
    return json.dumps({"jsonrpc": "2.0", "id": msg["id"], "result": result})
=== lines
json.loads(line) :: A crash here takes down the server for everybody. With broken JSON you cannot even know the id, so the error reply uses `"id": null`.
methods[msg["method"]] :: A client may be newer than you and ask for something you do not know. A clear code lets it carry on without that feature.
"id": msg["id"] :: Notifications have no id. Answering one is a protocol error, and strict clients close the connection.
=== check
Answers with the same id :: json.loads(handle('{"jsonrpc":"2.0","id":7,"method":"hi"}', _M)) == {"jsonrpc": "2.0", "id": 7, "result": "hello"}
Unknown method :: _code('{"jsonrpc":"2.0","id":1,"method":"nope"}') == -32601
Broken JSON :: _code('{oops') == -32700
Bad parameters :: _code('{"jsonrpc":"2.0","id":1,"method":"bad"}') == -32602
Notifications get silence :: handle('{"jsonrpc":"2.0","method":"hi"}', _M) is None and handle('{"jsonrpc":"2.0","method":"nope"}', _M) is None
=== helpers
def _bad(p): raise ValueError("city is missing")
_M = {"hi": lambda p: "hello", "bad": _bad}
def _code(l): return json.loads(handle(l, _M))["error"]["code"]
=== hint
Write a small inner function `error(id, code, text)`. Check `"id" not in msg` at the end of every path, or once at the top after running the method.
=== solution
import json

def handle(line: str, methods: dict) -> str | None:
    def error(id, code, text):
        return json.dumps({"jsonrpc": "2.0", "id": id, "error": {"code": code, "message": text}})
    try:
        msg = json.loads(line)
    except json.JSONDecodeError:
        return error(None, -32700, "Parse error")
    silent, id = "id" not in msg, msg.get("id")
    method = methods.get(msg.get("method"))
    if method is None:
        return None if silent else error(id, -32601, f"Method not found: {msg.get('method')}")
    try:
        result = method(msg.get("params", {}))
    except ValueError as e:
        return None if silent else error(id, -32602, str(e))
    return None if silent else json.dumps({"jsonrpc": "2.0", "id": id, "result": result}, ensure_ascii=False)
```
