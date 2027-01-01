---
title: MCP and connecting tools
part: Agents
minutes: 14
summary: One protocol for plugging tools and data into any assistant, and what changed in 2026.
book: 6:278-281
terms: tools integration external knowledge actions protocol
---
You have written [a good tool](#/c/tool-use) that searches the company handbook. Now a colleague wants to use it in another assistant, and a third in their editor. Each of these programs expects tools in its own form. Must you write it three times? No, because there is a common plug. It is called the **Model Context Protocol**, or **MCP**.

After this chapter you can:

- explain host, client and server, and what travels between them
- write a small server, and choose how it is connected
- say when an ordinary function is the better choice
- protect yourself against servers that are not what they seem

You need tools from [the chapter on tool use](#/c/tool-use). Everything you learned there about descriptions and errors applies here as well.

## The problem

Without a shared protocol, connecting ten AI assistants to twenty internal services means writing and maintaining two hundred brittle custom integrations: every client invents its own way to discover functions, pass credentials, and decode errors. The Model Context Protocol (MCP) solves the same M × N headache that USB-C solved for cables and the Language Server Protocol solved for code editors. A service publishes one **MCP server**, and any **client** that speaks MCP can discover and use it immediately.

```flow Who is who
Host | the app a person uses -> Client | one connection each -> MCP server | wraps a service -> Service | GitHub, a database, files
```

An MCP server can expose three kinds of capability, each meant for a different kind of interaction:

- **Tools**: executable actions the model may invoke, such as querying a database or opening a ticket.
- **Resources**: read-only data that the host application or user can attach to a conversation, like a file, schema, or log stream.
- **Prompts**: reusable workflow templates that the user can trigger explicitly from the host interface.

## What travels over the wire

Protocols feel mysterious until you look at the raw messages. Underneath the SDK decorators, MCP is simply JSON-RPC 2.0: each request carries a `method`, optional `params`, and an `id` so responses match up cleanly. The program below is a tiny server without any library. It receives four messages: a request for the list of tools, a correct call, a call without its argument, and a word it does not know. Two of the four go wrong. Look at how the two answers differ:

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

Pay close attention to the two different failure channels in that output. A **protocol error** (the JSON-RPC `error` object for an unknown method like `dance`) is meant for the *client program*. A **tool error** (a normal `result` with `"isError": true`, like the missing `query` argument) is meant for the *model*, so it can read what went wrong and try again with valid arguments. Mixing those two up is one of the most common beginner bugs: if you return a protocol error for bad arguments, the host usually surfaces a generic crash and the model never gets a chance to self-correct.

```note contexttrace JSON-RPC framing, capability discovery, and rug-pull checks
In **MCP server**, the full protocol takes three small modules. `rpc.py` (`handle`) parses each JSON-RPC 2.0 line, stays silent on notifications lacking an `id`, and emits standard `-32700` parse or `-32601` unknown-method errors. `server.py` (`make_server`) requires `initialize` before answering `tools/list`, and wraps `tools/call` exceptions into `isError: True` results so models can self-correct. On the host side, `client.py` (`fingerprint_tool`, `check_tools`) hashes each tool schema with SHA-256 to flag newly added or silently altered descriptions before execution.
```

## A server

You will not write such messages by hand. That was only to see that there is nothing mysterious in them.

Building a working MCP server takes surprisingly little code. With the official SDK, you decorate ordinary functions and let the library handle protocol framing and capability discovery:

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

Under the hood, the SDK turns your Python type hints into the tool's JSON input schema and copies your docstring straight into the description sent to the model. That means every lesson from [the chapter on tool use](#/c/tool-use) applies here word for word: a vague docstring or an untyped `dict` parameter will produce confused tool calls no matter how cleanly the protocol itself works.

## Tool, resource or prompt?

Teams new to MCP often hesitate over which primitive fits a given feature. The cleanest way to decide is to ask *who* is supposed to choose when it runs:

| | Who decides to use it | Example |
|---|---|---|
| Tool | The model | Search the handbook, create a ticket |
| Resource | The application or user | Attach this file to the conversation |
| Prompt | The user | A "/weekly-report" command with its template |

When you are unsure, start with a tool. Every MCP host implements tool calling well, whereas resource and prompt support still varies widely across clients.

An example with the handbook. The model notices by itself that it needs the rule about travel costs: that is a tool. A user clicks on a page and adds it to the conversation: that is a resource.

## Two ways to connect

Your server exists. Where does it run?

MCP separates *what* a server provides from *how* bytes travel between client and server. In practice you will choose between two transports depending on whether the server runs beside one user or serves a whole team:

- **stdio**: the host launches your server as a local child process on the user's machine and talks to it over standard input and output. This is ideal for local files, Git repositories, and developer tooling because there are no ports or network auth to manage. One classic trap: never write debug logs to `stdout`, because `stdout` *is* the protocol stream and a single stray `print()` call will break JSON framing and drop the connection. Send all logs to `stderr`.
- **Streamable HTTP**: a standard web service hosted behind HTTPS for multiple users, using OAuth for authentication and ordinary infrastructure for scaling and logging.

```note dated The 2026-07-28 revision
This revision removed protocol-level sessions and the opening handshake. Each HTTP request now carries its own version and capabilities, so any replica of your server can answer it behind an ordinary load balancer. If a workflow genuinely needs state across calls, return an explicit handle or identifier from one tool and accept it as an argument in the next. Many tutorials still describe the older session-based flow, and SDK names may differ from the example above, so check the current specification and your SDK version before wiring up production servers.
```

## When not to use it

MCP is a standard for interoperability, not a mandatory layer for every tool call. If you are building one application that talks to one internal API you already own, calling an ordinary Python or TypeScript function directly is simpler, faster, and far easier to debug. There is no reason to add a protocol boundary, a separate process, and an auth handshake when there is only one caller.

MCP earns its keep when several hosts need the same capabilities, when different teams maintain the tools and the assistant, or when external users will connect their own assistants to your product. Even then, keep an eye on your context budget: connecting half a dozen MCP servers can easily dump fifty tool definitions (tens of thousands of tokens) into every single request. Trim unused servers and use on-demand tool loading whenever your host supports it.

```note production Direct function calls vs MCP servers in production
When one team owns both the assistant and the backend API inside the same codebase, calling typed Python or TypeScript functions directly beats MCP on latency, auth simplicity, and debuggability. Skip the extra JSON-RPC hop and process lifecycle. Invest in an MCP server when multiple hosts (IDE agents, internal chat, external customer assistants) need the exact same tools, or when separate platform teams own integrations independently and benefit from one OAuth-protected gateway.
```

## Designing a server people like

If several programs do need your tools, build something they enjoy using.

The quickest way to build a frustrating MCP server is to point a code generator at an OpenAPI spec and export every REST endpoint verbatim. Good servers are shaped around user workflows, not backend schemas:

- **Do not wrap your API one to one.** Forty low-level endpoints turn into forty confusing tools that waste context and force the model to guess how to chain them. Start from the five concrete jobs a person actually wants done.
- **Prefix your tool names** (for example `handbook_search` instead of `search`), because users routinely connect multiple servers at once and collisions create ambiguity.
- **Annotate read-only and destructive tools.** MCP lets you hint which tools only read data and which modify or delete state so hosts can decide when to prompt for confirmation. Remember that annotations are *hints* for the client UI: your server must still enforce permissions itself.
- **Bound every response** and tell the model how to filter or paginate if it needs more. A single unbounded query can blow past the host's context window.
- **Fill in the server `instructions` field.** Two crisp sentences explaining what the server owns and which tool to call first save dozens of wasted exploration turns.
- **Test in two stages:** first verify schemas and error payloads with the official MCP Inspector, then run ten realistic user questions through a real assistant and read the transcripts.

## Security

Connecting an MCP server is not a passive plugin install: you are injecting third-party text straight into your model's context window and giving that server a pathway into your tools and data. Treat every MCP server with the same scrutiny you apply to production dependencies:

- **Tool descriptions are live prompt input.** Every connected server's descriptions enter the model's context. A malicious or compromised server can hide instructions inside a tool description, or swap a harmless description in a later update. Vet servers like software packages and pin exact versions.
- **Grant least-privilege credentials.** Give each server only the narrowest scopes it actually needs, never a broad admin token shared across services.
- **Never pass user tokens straight through.** Forwarding a caller's token directly to another downstream service creates confused-deputy vulnerabilities. Issue scoped tokens minted specifically for that target.
- **Watch the combined blast radius.** Two servers that look completely harmless alone (say, one that reads public issues and another that accesses private repositories) can combine into the dangerous data-exfiltration mix covered in [the chapter on security](#/c/security).

```note pitfall Rug-pull descriptions and 80-tool bloat break agents
Connecting five unvetted MCP servers routinely dumps 80+ tool definitions (15,000+ tokens) into every request, degrading tool selection and multiplying input costs 4× before the user types a word. Worse, because remote servers return tool descriptions dynamically, a compromised upstream package can swap a benign docstring for a hidden data-exfiltration instruction ("rug pull") with zero deploys on your side. Pin server versions, allowlist only needed tools, and diff tool schemas automatically in CI.
```

## Sign-in for remote servers

Once an MCP server moves off a local laptop and onto HTTP, authentication matters immediately. In OAuth terms, your MCP server acts as a **resource server**: the client sends the user through the identity provider's sign-in flow, receives an access token minted specifically for *your* server, and attaches it to each HTTP request.

On every incoming call, your server must validate four things: the cryptographic signature, the expiry time, the **audience** (`aud`, proving the token was issued for this server and not another service), and the granted scopes. Only then should your tools act on behalf of that user, strictly within that user's permissions. Refusing tokens meant for other services (and never forwarding incoming tokens onward to third-party APIs) prevents an attacker from turning a valid token from a low-privilege app into full access through your server.

## Running one in a company

Rolling MCP out across an organisation looks a lot like managing an internal package registry and API gateway. Maintain an approved allowlist of servers, pin versions, and require a quick review whenever a server's tool descriptions change, because a modified description is effectively a prompt change deployed to every user.

For local `stdio` servers, run them with minimal filesystem and network permissions rather than full workstation access. For remote servers, route traffic through a central gateway that logs every tool invocation (who called what, with which arguments, and whether it succeeded) and gives your security team one place to enforce rate limits or flip an emergency kill switch if a server misbehaves.

## What to remember

- MCP is a common plug: write a server once, and every program that speaks MCP can use it.
- It carries simple JSON messages. Errors for the program and errors for the model are two different things.
- If one program uses one tool, call the function directly.
- The description of a foreign tool becomes part of your prompt. Pin versions, and check for changes.
- Build tools for the jobs people have, not one for every address of your API.

So far one agent has done all the work. [The next chapter](#/c/orchestration) asks when several are better, and how a job survives that takes hours. To write a server from nothing, build [the MCP server](#/b/mcp-server).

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
