---
title: JSON-RPC: requests and replies
stage: The parts that do the work
file: rpc.py
gives: Requests and replies that find each other again
prod: JSON-RPC 2.0 has been around since 2010, and your code editor uses it to talk to its language tools. The error codes are standard, so `-32601` means "method not found" wherever you see it.
deep: mcp#What travels over the wire
---
Two programs want to talk: an assistant that needs the weather, and a server that knows it. They may be written in different languages, by people who have never met. So they need an agreement about what a message looks like. MCP uses one that has existed since 2010, called [[json-rpc]].

## A question and its answer

Each message is one line of JSON:

```python
import json

request = '{"jsonrpc": "2.0", "id": 7, "method": "add", "params": {"a": 2, "b": 3}}'
msg = json.loads(request)
result = msg["params"]["a"] + msg["params"]["b"]
print(json.dumps({"jsonrpc": "2.0", "id": msg["id"], "result": result}))
```

```output
{"jsonrpc": "2.0", "id": 7, "result": 5}
```

The `method` says what is wanted, and `params` with which values. The `id` is a number that the sender chooses, and the reply carries the **same** one. So if three questions are on their way at once, every answer finds its question, in whatever order they arrive.

## Messages that want no answer

Sometimes one side only wants to mention something, such as "I am ready now". Such a message has **no id** and is called a **notification**. It gets no reply at all, not even if something goes wrong. Without an id, nobody would know what the reply belongs to.

## When something is wrong

Instead of `result`, the reply contains `error`, with an agreed number:

| Code | Meaning |
|---|---|
| -32700 | the line is not valid JSON |
| -32601 | there is no such method |
| -32602 | the parameters are wrong |

With invalid JSON you cannot even read the id. In that case it is `null`, in Python `None`:

```python
import json

print(json.dumps({"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "Parse error"}}))
```

```output
{"jsonrpc": "2.0", "id": null, "error": {"code": -32700, "message": "Parse error"}}
```

```predict
Q: A notification asks for a method that your server does not know. What do you send back?
- Error -32601 >> For a request, that would be right. But this message has no id.
+ Nothing >> A notification never gets an answer. The other side would not know what to do with one.
- An empty result >> That is an answer too.
```

```build
=== task
`handle(line, methods)` works only if nothing goes wrong. `methods` is a dictionary from names to functions, and each function takes the `params`.

1. For invalid JSON, return the error -32700 with the id `None`.
2. For an unknown method, return -32601.
3. If the method raises a `ValueError`, return -32602 with its message.
4. If the message has no `"id"`, return `None` in every case.

A small inner function `error(id, code, text)` saves you from repeating yourself. Use `ensure_ascii=False` for the result, so that signs such as ° stay readable.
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

## What you have now

A dependable way to exchange questions and answers. Your code editor uses the same format to talk to its language tools.

MCP adds an agreement about **which** methods there are.
