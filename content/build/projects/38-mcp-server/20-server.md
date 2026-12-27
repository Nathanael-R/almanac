---
title: Say hello, show your tools, run one
stage: The parts that do the work
file: server.py
gives: A server any assistant can connect to
prod: Pay close attention to `isError: true`: it signals that the JSON-RPC call succeeded even though the tool itself failed, letting the model read the error text and recover, whereas a protocol-level error is usually swallowed by the host before the model ever sees it.
deep: mcp#A server | mcp#Tool, resource or prompt?
---
An MCP session always follows the same polite three-step ritual. First, the host sends `initialize` so both sides agree on a protocol version they actually support and declare what capabilities they offer. Next, the host calls `tools/list` to discover what tools exist, along with the descriptions and JSON schemas the model needs to use them. Only after that handshake does `tools/call` run.

Handling errors cleanly splits along one crisp line. If the host forgets to say hello first or asks for a tool name that does not exist, that is a client bug and deserves a JSON-RPC protocol error. If a real tool runs and fails (say *"No weather data for Paris"*), wrap that message inside a normal result with `isError: True` so the model can see what went wrong and try another city.

```build
=== task
Return a function that takes a line and returns a reply. `initialize` returns the client's version if it is in `VERSIONS`, else your newest. Tool failures become a **result** with `isError: True`. Before `initialize`, tool methods raise `ValueError`.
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
