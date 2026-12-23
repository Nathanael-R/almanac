---
title: MCP and connecting tools
part: Agents
minutes: 9
summary: One protocol for plugging tools and data into any assistant, and what changed in 2026.
book: 6:278-281
terms: tools integration external knowledge actions protocol
---
## The problem

Ten assistants and twenty services would need two hundred custom integrations. The Model Context Protocol defines one interface. A service writes one **server**, and any **client** that speaks MCP can use it.

```flow Who is who
Host | the app a person uses -> Client | one connection each -> MCP server | wraps a service -> Service | GitHub, a database, files
```

A server can offer:

- **Tools**: actions the model may call.
- **Resources**: data the application can load.
- **Prompts**: templates the user can pick.

## A server

```python With the official Python SDK
from mcp.server.fastmcp import FastMCP

mcp = FastMCP("handbook")

@mcp.tool()
def search_handbook(query: str, limit: int = 5) -> list[dict]:
    """Search company policy. Returns short passages with their section title.
    Use for questions about leave, equipment, training or releases."""
    return search(query, min(limit, 20))

if __name__ == "__main__":
    mcp.run()          # stdio: the host starts it as a local process
```

The type hints become the schema and the docstring becomes the description, so the advice in chapter 22 applies word for word.

## Two ways to connect

- **stdio**: the host starts your server as a process on the same computer. Good for local files and developer tools. Print logs to stderr, since stdout carries the protocol.
- **Streamable HTTP**: a normal web service, for many users, with OAuth for sign-in.

```note dated The 2026-07-28 revision
This revision removed protocol-level sessions and the opening handshake. Each HTTP request now carries its own version and capabilities, so any copy of your server can answer it behind an ordinary load balancer. If you need state, return an identifier from a tool and accept it as an argument later. Many tutorials still describe the older session-based design, and SDK names may differ from the example above, so check the current specification and your SDK's version.
```

## Security

- A server's tool descriptions enter your model's context. A malicious one can carry instructions. Install servers as carefully as you install packages, and pin versions.
- Give each server the narrowest credentials that work.
- Never pass a user's token through to another service. Issue one for the purpose.
- Combining servers can create the dangerous mix from chapter 41, even if each is safe alone.

## When not to use it

If one application calls one internal API, an ordinary function is simpler. MCP pays off when several clients need the same tools, or when other people will connect to yours. Watch the size too: fifty connected tools can take tens of thousands of tokens on every call. Load them on demand if your client supports it.

## What travels over the wire

MCP messages are JSON-RPC: a method, parameters and an id. Seeing them once removes the mystery.

```python run A server in miniature
import json
def search_handbook(query, limit=5):
    pages = {"leave": "25 days of paid leave", "remote": "three days a week from home"}
    return [{"section": k, "text": v} for k, v in pages.items() if any(w in v or w == k for w in query.lower().split())][:limit]

TOOLS = {"search_handbook": {"fn": search_handbook, "description": "Search company policy.",
         "schema": {"type": "object", "properties": {"query": {"type": "string"}}, "required": ["query"]}}}

def handle(line):
    req = json.loads(line)
    ok = lambda result: json.dumps({"jsonrpc": "2.0", "id": req["id"], "result": result})
    if req["method"] == "tools/list":
        return ok({"tools": [{"name": n, "description": t["description"], "inputSchema": t["schema"]} for n, t in TOOLS.items()]})
    if req["method"] == "tools/call":
        p = req["params"]
        try:
            text, failed = json.dumps(TOOLS[p["name"]]["fn"](**p["arguments"])), False
        except Exception as e:
            text, failed = f"{type(e).__name__}: {e}", True       # for the model to read and correct
        return ok({"content": [{"type": "text", "text": text}], "isError": failed})
    return json.dumps({"jsonrpc": "2.0", "id": req["id"], "error": {"code": -32601, "message": "Method not found"}})

for message in ({"method": "tools/list"}, {"method": "tools/call", "params": {"name": "search_handbook", "arguments": {"query": "paid leave"}}},
                {"method": "tools/call", "params": {"name": "search_handbook", "arguments": {}}}, {"method": "dance"}):
    print(handle(json.dumps({"jsonrpc": "2.0", "id": 1, **message})))
```

There are two kinds of failure. A **protocol error** (unknown method) is for the program. A **tool error** (`isError`) is for the *model*, which can read it and try again. Mixing them up is a common beginner's fault: the model never learns what it did wrong.

## Tool, resource or prompt?

| | Who decides to use it | Example |
|---|---|---|
| Tool | The model | Search the handbook, create a ticket |
| Resource | The application or user | Attach this file to the conversation |
| Prompt | The user | A "/weekly-report" command with its template |

If in doubt, use a tool. It is what clients support best.

## Designing a server people like

- **Do not wrap your API one to one.** Forty endpoints become forty poor tools. Start from five things a person wants to get done.
- **Names with a prefix** (`handbook_search`), since the client may hold several servers with a `search`.
- **Mark** which tools only read and which destroy things. Clients use these hints to decide when to ask. They are *hints*: your server still has to check rights.
- **Limit the output** and say how to get more.
- **Write the instructions field**: two sentences on what the server is for and in which order to use the tools.
- **Test with the official Inspector**, then with a real assistant and ten real questions.

## Sign-in for remote servers

Your server is an OAuth *resource server*. The client sends the user to the sign-in page, gets a token meant for *your* server, and presents it with each request. You check the signature, the expiry, the **audience** (was it issued for you?) and the scopes. Then you act as that user, with that user's rights. A token meant for another service must be refused, even if it is valid. Accepting it, or passing yours on, makes your server a tool for attackers.

## Running one in a company

Keep an approved list of servers. Pin versions, and review when descriptions change, because a changed description is a changed instruction to your model. Run local servers with few rights. Log every call with user and arguments. Put remote ones behind a gateway, so there is one place for limits and for the off switch.

```quiz
Q: What does MCP standardise?
- How models think
+ How applications discover and call external tools and data
- How prompts are written
> It is the plug between hosts and services. Tool quality is still up to you.

Q: Your local stdio server prints a debug line and the client disconnects. Why?
+ stdout is the protocol channel
- Debug mode is unsupported
- The port was blocked
> Over stdio, anything printed to stdout must be a protocol message. Send logs to stderr.

Q: The model calls your tool without a required argument. How should the server answer?
- With a protocol error, so the client disconnects
+ With a normal result marked as an error that names the missing argument
- With an empty result
> The model reads tool errors and corrects itself. Protocol errors usually never reach it.

Q: You wrap a 60-endpoint REST API as 60 MCP tools. What is the likely result?
+ The model chooses badly and the definitions fill the context
- Better results, as nothing is missing
- Faster calls
> Design around a few tasks people want done, not around your API.
```
