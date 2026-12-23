---
title: An MCP server
level: Medium
summary: MCP is how assistants plug into other people's tools and data. Speak the protocol by hand once, and every integration after that is familiar.
teaches: JSON-RPC, handshakes, the stateless 2026 version, tool discovery, protocol errors, consent
milestones: The parts that do the work :: It answers every message of the protocol | The working program :: A real app can start it, and you wrote the other side too
run: python run.py
brief: research-agent
---
```play Talk to your server
select ask = tools/list, tools/call, unknown/method :: Method
text city = Lagos :: Argument
===
from server import make_server
from weather import TOOLS
import view, json
serve = make_server("weather", TOOLS)
serve(json.dumps({"jsonrpc": "2.0", "id": 0, "method": "initialize", "params": {"protocolVersion": "2025-06-18"}}))
req = {"jsonrpc": "2.0", "id": 1, "method": ask, "params": {"name": "get_weather", "arguments": {"city": city}} if ask == "tools/call" else {}}
view.message("Assistant sends", json.dumps(req))
r = json.loads(serve(json.dumps(req)))
view.message("Your server answers", json.dumps(r, indent=1, ensure_ascii=False), "bad" if "error" in r or r.get("result", {}).get("isError") else "good")
```

## Where you meet it

- **Claude, ChatGPT, Cursor, VS Code** and others can use the same server. Write the integration once instead of once per assistant.
- **Inside companies**, a server in front of the ticket system or the data warehouse, so that every internal assistant gets the same, controlled access.

## If you join a team that uses it

In practice you use the official SDK, and the code looks like a web framework: `@server.tool()`. Ask *who may call this server*, *as whom does it act*, and *what does it return that an attacker could have written?* Most real problems with MCP are about permissions, not about the protocol.
