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

Suppose that you have ten assistants and twenty services. If each has to be connected with each, that is two hundred connections, and every one is different. It used to be like that with cables too: each device had its own plug. Then came USB-C.

The **Model Context Protocol**, or **MCP**, is such a plug for AI. A service offers one **MCP server**. Any assistant that speaks MCP, called a **client**, can use it at once.

```flow Who is who
Host | the app a person uses -> Client | one connection each -> MCP server | wraps a service -> Service | GitHub, a database, files
```

A server can offer three kinds of things, and each is for a different purpose:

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

Look closely: there are two kinds of errors here.

- If the **program** has done something wrong, such as calling `dance`, which doesn't exist, it gets a **protocol error**. That is the `error` in the output.
- If the **model** has done something wrong, such as leaving out `query`, it gets an ordinary answer with `"isError": true`. The model can read that, understand it, and try again.

Many beginners mix these up. Then the model never learns what it did wrong.

```note contexttrace Where you will build this
In **MCP server**, you write everything in three small files. `rpc.py` reads the messages and answers in the right form. `server.py` says which tools there are, and runs them. `client.py` takes a fingerprint of each tool, and notices if somebody has changed it in secret.
```

## A server

You will not write such messages by hand. That was only to see that there is nothing mysterious in them.

You don't have to write all of this yourself. There is an official library. You write ordinary functions, and it does the rest:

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

From your types, the library makes the form for the model. From the text under the function name, it makes the description. So everything from [the chapter on tool use](#/c/tool-use) counts here too. If the description is unclear, the model will use the tool wrongly, however well everything else works.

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

- **stdio**: the server runs as a small program on the user's own computer. The two talk directly, and no network is needed. That is good for files and for tools for programmers. There is one trap: the program talks through its normal output. So a single stray `print()` breaks the conversation. Write your notes to `stderr` instead.
- **Streamable HTTP**: the server is on the internet, like a website, and many people can use it. They have to log in first.

```note dated What changed on 28 July 2026
There used to be a greeting at the beginning, and then a connection that both sides remembered. That is gone. Now each request brings along everything that is needed. So any copy of your server can answer it.

If you have to remember something between two calls, return a number, and let it be sent along next time. Many tutorials still show the old way. So check which version yours is for.
```

## When not to use it

MCP is useful if several sides have to fit together. But you don't always need it. If you have one app and one service, and both are yours, just call the function. That is simpler and faster, and mistakes are easier to find.

MCP is worth it if several assistants need the same tools, or if different teams look after them. It also helps if your customers want to connect their own assistants. But watch the number. Six servers can easily have fifty tools, and their descriptions are sent along each time. Switch off what you don't need.

```note production Do you need MCP at all?
If the assistant and the tool are in the same program, just call the function. That is faster and simpler.

MCP is worth it if several programs need the same tool, for example your code editor, your chat and your customer service. Or if another team looks after the tool.
```

## Designing a server people like

If several programs do need your tools, build something they enjoy using.

There are programs that turn each function of an old system into a tool, just like that. It is quick, and the result is annoying. It is better to ask yourself what people want to **do**, and build tools for that:

- **Do not wrap your API one to one.** Forty low-level endpoints turn into forty confusing tools that waste context and force the model to guess how to chain them. Start from the five concrete jobs a person actually wants done.
- **Put the name of your server in front**, such as `handbook_search` and not just `search`. Many people use several servers, and then there would be three tools called `search`.
- **Annotate read-only and destructive tools.** MCP lets you hint which tools only read data and which modify or delete state so hosts can decide when to prompt for confirmation. Remember that annotations are *hints* for the client UI: your server must still enforce permissions itself.
- **Bound every response** and tell the model how to filter or paginate if it needs more. A single unbounded query can blow past the host's context window.
- **Fill in the server `instructions` field.** Two crisp sentences explaining what the server owns and which tool to call first save dozens of wasted exploration turns.
- **Test in two stages:** first verify schemas and error payloads with the official MCP Inspector, then run ten realistic user questions through a real assistant and read the transcripts.

## Security

If you connect a server, you let a stranger write into your prompt. And you give them a way to your tools. So be as careful as you are with other people's programs:

- **The model reads the descriptions and believes them.** Somebody can hide an order in one, or change it later. So check what you connect, and always use a fixed version.
- **Give each server only the rights it needs.** Never one key that opens everything.
- **Don't pass on a user's key.** If somebody gave it to you for your service, it isn't meant for another one. Get a separate one for that, which only works there.
- **Think about what they can do together.** One server reads messages from strangers. Another can open secret files. Each is harmless on its own. Together, they can give away secrets. You will find more on that in [the chapter on security](#/c/security).

```note pitfall Too many tools, and ones that change
If you connect five servers, you can quickly have 80 tools. Their descriptions are sent along each time. That costs a lot, and the model picks the wrong one more often.

There is also a danger. The description comes from somebody else, and they can change it tomorrow and hide an order in it. So only allow the tools you need, use a fixed version, and check if something has changed.
```

## Sign-in for remote servers

On your own computer, nobody has to log in. On the internet, they do. It works like a hotel. The user shows who they are at reception, and gets a card, called a **token**. This card only opens **your** server, and has to be shown at each request.

Your server checks four things each time. Is the card real? Is it still valid? Is it meant for **this** server? And what does it allow? Only then may the tool do something, and only what this user is allowed to do.

The third question is easily forgotten. Without it, somebody can come in with a card from a different service.

## Running one in a company

If a whole company uses MCP, it needs a few rules. Keep a list of the servers that are allowed. Use fixed versions. And look again when a description changes, because that is as if somebody had changed the prompt for everybody.

A server on your own computer should only see the folders that it needs. If it is on the internet, send all requests through one place. There, you write down who did what. And you can switch off a server at once if it causes trouble.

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
