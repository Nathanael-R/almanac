---
title: The newer version: no hello
stage: The working program
file: stateless.py
gives: One server that both old and new apps can use
prod: This is why the change was made. With a handshake, the second request had to reach the same copy of your server as the first. Now any copy behind a load balancer can answer any request.
deep: mcp#Two ways to connect | architecture
---
In July 2026 the protocol changed. The opening `initialize` is gone. Instead, **every request** says in a field called `_meta` which version it speaks and what the client can do. A new method, `server/discover`, tells what the server offers. Requests stand on their own: the protocol is now [[stateless]].

Old apps will be around for years, so a good server answers both. You do not have to write the tools again: put a thin layer in front.

```predict
Q: A request arrives without a version in `_meta`. What is it?
- An error, always >> Then every older app stops working on the day you update.
+ Probably an older app, so hand it to the old server >> The old rules still protect it: without `initialize`, tools are refused.
- A request in the newest version >> Never assume. The version decides what the answer must look like.
```

```build
=== task
`make_both(name, tools)` returns a function like `make_server`. Without `io.modelcontextprotocol/protocolVersion` in `_meta`, the line goes to the old server. A version not in `MODERN`: error `-32022`, with `data` holding `supported` and `requested`. No `clientCapabilities` in `_meta`: error `-32602`. `server/discover` returns `supportedVersions` and `capabilities`. Every result gets `resultType: "complete"` and the server's name in its `_meta`. `server/discover` and `tools/list` also get `ttlMs` and `cacheScope`, and tools are sorted by name.
=== starter
import json
from server import make_server

MODERN = ["2026-07-28"]
VERSION = "io.modelcontextprotocol/protocolVersion"
CAPABILITIES = "io.modelcontextprotocol/clientCapabilities"

def make_both(name: str, tools: dict):
    old, worker = make_server(name, tools), make_server(name, tools)
    worker(json.dumps({"jsonrpc": "2.0", "id": 0, "method": "initialize", "params": {}}))

    def refuse(id, code, text, **extra):
        return json.dumps({"jsonrpc": "2.0", "id": id, "error": {"code": code, "message": text, **extra}})

    def answer(line: str) -> str | None:
        try:
            message = json.loads(line)
            meta = message.get("params", {}).get("_meta", {})
        except (ValueError, AttributeError):
            return old(line)
        if False:
            return old(line)
        id, method = message.get("id"), message.get("method")
        if meta[VERSION] not in MODERN:
            return refuse(id, -32022, "Unsupported protocol version", data={"supported": MODERN, "requested": meta[VERSION]})
        if False:
            return refuse(id, -32602, f"Missing {CAPABILITIES}")
        if method == "server/discover":
            reply = {"jsonrpc": "2.0", "id": id, "result": {"supportedVersions": MODERN, "capabilities": {"tools": {}}}}
        elif method == "initialize":
            return refuse(id, -32601, "Method not found: initialize")
        else:
            reply = json.loads(worker(line) or "null")
        if not reply or "error" in reply:
            return json.dumps(reply) if reply else None
        result = reply["result"]
        result["resultType"] = "complete"
        result["_meta"] = {"io.modelcontextprotocol/serverInfo": {"name": name, "version": "1.0"}}
        if method in ("server/discover", "tools/list"):
            result.update(ttlMs=3600000, cacheScope="public")
        if method == "tools/list":
            result["tools"] = result["tools"]
        return json.dumps(reply, ensure_ascii=False)
    return answer
=== lines
if False: :: Older apps have no `_meta`. All of them now get an error they do not know.
if False: :: The specification calls this field required. If you let it pass, clients never learn that they are wrong.
result["tools"] :: The order may change from start to start. The tools stand at the beginning of the prompt, so each change makes the [[prompt-cache]] useless.
=== check
Old apps still work :: _old() == [True, True]
New apps need no hello :: _new("tools/call", {"name": "get_weather", "arguments": {"city": "Oslo"}})["result"]["content"][0]["text"].startswith("-4")
Tells what it can do :: _new("server/discover")["result"]["supportedVersions"] == ["2026-07-28"] and "tools" in _new("server/discover")["result"]["capabilities"]
Refuses a version it does not speak :: _new("tools/list", version="1900-01-01")["error"]["code"] == -32022 and _new("tools/list", version="1900-01-01")["error"]["data"] == {"supported": ["2026-07-28"], "requested": "1900-01-01"}
Needs to know the client :: _new("tools/list", caps=False)["error"]["code"] == -32602
The list can be cached, in a fixed order :: _new("tools/list")["result"]["cacheScope"] == "public" and [t["name"] for t in _new("tools/list")["result"]["tools"]] == ["a", "get_weather", "z"]
Each copy answers alone :: all(_new("tools/list")["result"]["resultType"] == "complete" for _ in range(3))
=== helpers
from weather import TOOLS
T = {"z": TOOLS["get_weather"], **TOOLS, "a": TOOLS["get_weather"]}
def _new(method, params=None, version="2026-07-28", caps=True):
    meta = {VERSION: version, **({CAPABILITIES: {}} if caps else {})}
    return json.loads(make_both("w", T)(json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": {**(params or {}), "_meta": meta}})))
def _old():
    s = make_both("w", T); ask = lambda m, p={}: json.loads(s(json.dumps({"jsonrpc": "2.0", "id": 1, "method": m, "params": p})))
    return ["error" in ask("tools/list"), "result" in ask("initialize", {"protocolVersion": "2025-06-18"}) and "result" in ask("tools/list")]
=== hint
Keep a second old server that has already been greeted. New requests go there, and you dress up its answer.
=== solution
import json
from server import make_server

MODERN = ["2026-07-28"]
VERSION = "io.modelcontextprotocol/protocolVersion"
CAPABILITIES = "io.modelcontextprotocol/clientCapabilities"

def make_both(name: str, tools: dict):
    old, worker = make_server(name, tools), make_server(name, tools)
    worker(json.dumps({"jsonrpc": "2.0", "id": 0, "method": "initialize", "params": {}}))

    def refuse(id, code, text, **extra):
        return json.dumps({"jsonrpc": "2.0", "id": id, "error": {"code": code, "message": text, **extra}})

    def answer(line: str) -> str | None:
        try:
            message = json.loads(line)
            meta = message.get("params", {}).get("_meta", {})
        except (ValueError, AttributeError):
            return old(line)
        if VERSION not in meta:
            return old(line)
        id, method = message.get("id"), message.get("method")
        if meta[VERSION] not in MODERN:
            return refuse(id, -32022, "Unsupported protocol version", data={"supported": MODERN, "requested": meta[VERSION]})
        if CAPABILITIES not in meta:
            return refuse(id, -32602, f"Missing {CAPABILITIES}")
        if method == "server/discover":
            reply = {"jsonrpc": "2.0", "id": id, "result": {"supportedVersions": MODERN, "capabilities": {"tools": {}}}}
        elif method == "initialize":
            return refuse(id, -32601, "Method not found: initialize")
        else:
            reply = json.loads(worker(line) or "null")
        if not reply or "error" in reply:
            return json.dumps(reply) if reply else None
        result = reply["result"]
        result["resultType"] = "complete"
        result["_meta"] = {"io.modelcontextprotocol/serverInfo": {"name": name, "version": "1.0"}}
        if method in ("server/discover", "tools/list"):
            result.update(ttlMs=3600000, cacheScope="public")
        if method == "tools/list":
            result["tools"] = sorted(result["tools"], key=lambda t: t["name"])
        return json.dumps(reply, ensure_ascii=False)
    return answer
```

```play Old app, new app, unknown app
pick app = old:An app from 2025, new:A new app, future:An app from the future :: Who asks
===
import json, view
from stateless import make_both, VERSION, CAPABILITIES
from weather import TOOLS
s = make_both("weather", TOOLS)
def say(method, params):
    line = json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": params}); view.message("App", line)
    r = json.loads(s(line)); view.message("Server", json.dumps(r)[:420], "bad" if "error" in r else "good")
if app == "old": say("initialize", {"protocolVersion": "2025-06-18"}); say("tools/list", {})
else: say("tools/list", {"_meta": {VERSION: "2026-07-28" if app == "new" else "2031-01-01", CAPABILITIES: {}}})
view.say("Two messages, and both must reach the same copy of the server." if app == "old" else "One message is enough. The error names the versions that work, so the app can try again." if app == "future" else "One message is enough, and any copy of the server can answer it.")
```
