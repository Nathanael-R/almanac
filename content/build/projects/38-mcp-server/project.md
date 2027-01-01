---
title: An MCP server
level: Medium
summary: The Model Context Protocol (MCP) is the common plug between AI assistants and tools. You write both sides of it by hand, once, and after that no integration will be a mystery.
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

## What you will build

A server that offers a tool, a small weather service, to any assistant that speaks [[mcp]]. Claude, Cursor and VS Code could connect to it. Then you write the other side as well: a program that finds servers, checks them, and uses their tools.

## Before you start

You need dictionaries, JSON and functions that return functions. **A coding agent** explains what a tool is and why a model needs a description of it. Do that project first if you can.

## How the lessons connect

1. **The language.** How messages look, and how questions and answers find each other (lesson 1).
2. **The server.** Greet, show the tools, run one (lesson 2).
3. **Trust.** Notice if a server changes its tools after you agreed (lesson 3).
4. **Real life.** Support older and newer apps at the same time (lesson 4), be started by a desktop app (lesson 5), build the app's side (lesson 6), and make both usable (lesson 7).

## Why this matters at work

Before MCP, each assistant needed its own connection to each system. For 5 assistants and 20 systems, that makes 100. With a common protocol, everyone builds one side once, which makes 25.

In companies, an MCP server often stands in front of the customer database or the ticket system, so that all assistants use the same controlled way in. Ask three questions there. Who may use this server? With whose rights does it act? And can a stranger's text come through it to the model? Most problems with MCP are not mistakes in the protocol. They are answers to these questions that nobody had thought about.

## In production

You would normally use the official library, where a tool takes a few lines. You write it by hand here so that you can find the cause when "the server does not connect". Local servers are started by the app itself. Remote ones run on the web and need a sign-in for each user.

What goes wrong most often:

- **One key for everybody.** The server acts with an administrator's rights, and so does each person who uses it.
- **Far too many tools.** The descriptions of fifty tools are sent along with every message, and the model picks the wrong one.
- **Text from strangers.** A support ticket contains instructions, and the assistant follows them.
