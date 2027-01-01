---
title: The MCP server: handshake, list, call
stage: The parts that do the work
file: server.py
gives: A server any assistant can connect to
prod: `isError: true` means the message got through but the tool itself failed. The model gets to read that error and try something else. If you send a protocol error, the host usually handles it and the model never sees what went wrong.
deep: mcp#A server | mcp#Tool, resource or prompt?
---
An assistant meets your server for the first time. It does not know what the server can do, or whether both speak the same version of the protocol. So every conversation begins with the same three steps:

| Method | Question | Answer |
|---|---|---|
| `initialize` | "I speak version X. And you?" | the version, and the server's name |
| `tools/list` | "What can you do?" | all tools with their descriptions |
| `tools/call` | "Please do this" | the result |

(In the summer of 2026 the first step was dropped in a new version. You will deal with that in lesson 4. Many apps still use this one.)

## Agree on a version

If you know the version the client asks for, confirm it. If not, name your newest one. The client can then decide whether it can work with that:

```python
VERSIONS = ["2024-11-05", "2025-03-26", "2025-06-18"]
for asked in ["2025-03-26", "2099-01-01"]:
    print(asked, "->", asked if asked in VERSIONS else VERSIONS[-1])
```

```output
2025-03-26 -> 2025-03-26
2099-01-01 -> 2025-06-18
```

Never confirm a version you do not know. It would look fine now, and fail later, where nobody can explain it.

## Show the tools, not the functions

In `weather.py`, each tool has a description, a schema, and the function itself under `run`. A function cannot be turned into JSON, and it is nobody's business. So pick out the fields:

```python
from weather import TOOLS

print(list(TOOLS["get_weather"]))
print([{"name": n, "description": t["description"]} for n, t in TOOLS.items()])
```

```output
['description', 'inputSchema', 'run']
[{'name': 'get_weather', 'description': 'Current weather for one city.'}]
```

## Two kinds of errors

This is the most important distinction in this lesson. Who can do something about the error?

- **A mistake by the client**: an unknown tool, or no greeting. The program is wrong, so it gets a protocol error. Raise a `ValueError`, and `handle` does the rest.
- **The tool ran and failed**: "No weather for Paris. Known cities: Lagos, Oslo, Lima". This is useful for the **model**, which can try another city. So it goes into a normal result, with `isError` set to true.

If you send the second kind as a protocol error, the model often never sees it.

```predict
Q: A model asks for the weather in "Olso", a typing mistake. How should the server reply?
+ A result with `isError: True` and the list of known cities >> The model reads it, recognises the mistake, and asks again for Oslo.
- A protocol error with the code -32602 >> The app usually handles that itself, and the model does not learn what was wrong.
- An empty result >> The model could take that for "no weather", or invent some.
```

```build
=== task
Complete `make_server`. Use `state = {"ready": False}` to remember whether the greeting has taken place.

1. `initialize` sets `ready`, and confirms the version only if it is in `VERSIONS`. Otherwise it returns the newest.
2. `list_tools` and `call_tool` raise a `ValueError` before the greeting.
3. `list_tools` returns `name`, `description` and `inputSchema` for each tool.
4. `call_tool` raises a `ValueError` for an unknown tool. If the tool itself raises an exception, return its text with `isError` set to `True`.
=== starter
from rpc import handle

VERSIONS = ["2024-11-05", "2025-03-26", "2025-06-18"]

def make_server(name: str, tools: dict):
    def initialize(params):
        return {"protocolVersion": params["protocolVersion"], "serverInfo": {"name": name, "version": "1.0"}, "capabilities": {"tools": {}}}

    def list_tools(params):
        return {"tools": list(tools)}

    def call_tool(params):
        text = tools[params["name"]]["run"](**params["arguments"])
        return {"content": [{"type": "text", "text": text}], "isError": False}

    methods = {"initialize": initialize, "tools/list": list_tools, "tools/call": call_tool}
    return lambda line: handle(line, methods)
=== lines
params["protocolVersion"] :: Promising a version you do not know is a lie that breaks later. This **handshake** is how old and new programs keep working together for years.
list(tools) :: Only names. The model needs name, description and `inputSchema`. Do not hand over `run`: a function cannot become JSON.
["run"](**params["arguments"]) :: "No weather for Paris. Known cities: …" is useful **to the model**, so it belongs in the result with `isError: True`. An unknown tool name, however, is a mistake by the client: raise `ValueError`.
=== check
Agrees on a version :: _ask("initialize", {"protocolVersion": "2025-03-26"})["result"]["protocolVersion"] == "2025-03-26" and _ask("initialize", {"protocolVersion": "2099-01-01"})["result"]["protocolVersion"] == "2025-06-18"
Describes its tools :: set(_ask("tools/list")["result"]["tools"][0]) == {"name", "description", "inputSchema"}
Runs a tool :: _ask("tools/call", {"name": "get_weather", "arguments": {"city": "Oslo"}})["result"]["content"][0]["text"].startswith("-4")
A failed tool is a result :: _ask("tools/call", {"name": "get_weather", "arguments": {"city": "Paris"}})["result"]["isError"] is True
An unknown tool is an error :: _ask("tools/call", {"name": "nope", "arguments": {}})["error"]["code"] == -32602
Hello comes first :: "error" in _ask("tools/list", hello=False)
=== helpers
import json
from weather import TOOLS
def _ask(method, params=None, hello=True):
    s = make_server("w", TOOLS)
    if hello: s(json.dumps({"jsonrpc": "2.0", "id": 0, "method": "initialize", "params": {"protocolVersion": "2025-06-18"}}))
    return json.loads(s(json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": params or {}})))
=== hint
Keep `state = {"ready": False}` in `make_server`. In `call_tool`: check the name, then `try` running it and `except Exception as e` returns the text of `e` with `isError: True`.
=== solution
from rpc import handle

VERSIONS = ["2024-11-05", "2025-03-26", "2025-06-18"]

def make_server(name: str, tools: dict):
    state = {"ready": False}

    def initialize(params):
        state["ready"] = True
        asked = params.get("protocolVersion")
        return {"protocolVersion": asked if asked in VERSIONS else VERSIONS[-1], "serverInfo": {"name": name, "version": "1.0"}, "capabilities": {"tools": {}}}

    def need_hello():
        if not state["ready"]:
            raise ValueError("Call initialize first")

    def list_tools(params):
        need_hello()
        return {"tools": [{"name": n, "description": t["description"], "inputSchema": t["inputSchema"]} for n, t in tools.items()]}

    def call_tool(params):
        need_hello()
        if params.get("name") not in tools:
            raise ValueError(f"Unknown tool: {params.get('name')}")
        try:
            text, failed = str(tools[params["name"]]["run"](**params.get("arguments", {}))), False
        except Exception as e:
            text, failed = str(e), True
        return {"content": [{"type": "text", "text": text}], "isError": failed}

    methods = {"initialize": initialize, "tools/list": list_tools, "tools/call": call_tool}
    return lambda line: handle(line, methods)
```

## What you have now

A complete MCP server. Any assistant that speaks this version could use it.

Now change sides for a moment. You are the assistant, and a server written by a stranger tells you what its tools do. Should you believe it?
