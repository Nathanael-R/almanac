---
title: An MCP server
level: Medium
summary: The Model Context Protocol (MCP) is the standard plug that connects AI assistants to external tools and data. Speak the JSON-RPC protocol by hand once, and every server or client integration you meet afterwards will make instant sense.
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

## Where you see this in real products

Before MCP, every AI app had to build its own custom connector for Slack, GitHub, Jira, or an internal database. A shared protocol lets tools and assistants meet in the middle:

- **Cross-assistant integrations.** Clients like Claude, ChatGPT, Cursor, and VS Code can all speak to the same MCP server, meaning a team can build and maintain one connector instead of rewriting it for every AI product their users adopt.
- **Controlled internal data gateways.** Inside larger companies, engineering teams often place an MCP server in front of their issue tracker, CRM, or analytics warehouse so every internal agent accesses company data through one audited, standardized interface.

## What to look for on an engineering team

In day-to-day work you will almost always use an official SDK where defining a tool looks as clean as writing a web route (`@server.tool()`). Knowing the underlying handshake, stateless transport, and error structure still pays off whenever a connection fails silently or behaves differently across clients. More importantly, pay close attention to security: ask *who is authenticated to call this server*, *whose permissions it acts with downstream*, and *whether any text returned by a tool could contain untrusted user input that hijacks the assistant*. Most real-world MCP incidents are authorization and prompt-injection bugs, not protocol bugs.

## Production stack, trade-offs, and what blows up

The pure-Python JSON-RPC server you build here demystifies the wire protocol; in production, teams author servers with `FastMCP` or TypeScript `@modelcontextprotocol/sdk`, running local `stdio` servers for desktop apps or stateless Streamable HTTP servers behind OAuth 2.1 gateways (`Cloudflare Workers`, `Auth0`, `Kong`) with audit logs. The trade-off is reach versus security surface: local `stdio` inherits OS permissions with zero network ops, whereas remote HTTP serves whole teams but requires strict per-user token scoping and rate limits.

- **Using a shared service-account token instead of per-user OAuth:** every employee inherits admin permissions through the assistant, turning routine queries into cross-tenant data leaks.
- **Exposing dozens of chatty, loosely typed tools on one server:** bloated tool schemas burn thousands of input tokens on every turn and make models call the wrong tool.
- **Returning raw third-party text without sanitization or consent gates:** untrusted ticket or email bodies can prompt-inject the client into invoking write-capable tools on another connected MCP server.
