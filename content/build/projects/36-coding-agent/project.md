---
title: A coding agent
level: Medium
summary: Tools like Claude Code and Cursor are built around a surprisingly clean idea: a model running in a loop with file and test tools. Build that agent loop yourself, complete with path sandboxing, safe edits, and human approval checks.
teaches: Tool schemas, the agent loop, sandboxed paths, safe edits, permissions, compaction
milestones: The parts that do the work :: The loop fixes a bug in memory | The working program :: It works on a real folder, shows the change and asks first
run: python run.py
brief: support-agent
---
```play Watch it fix a bug
look :: Follow the order: look, change, test. Then refuse it something.
pick limit = 8:Enough steps, 2:Only two steps :: It gets
check ask = off :: Refuse all edits
===
from loop import run_agent
from permissions import guard
from tools import make_tools
from workspace import FILES, scripted_model, run_tests
import view
files = dict(FILES)
tools = make_tools(files, lambda: run_tests(files))
tools = guard(tools, {"edit_file"}, lambda name, args: not ask)
r = run_agent("The discount is wrong. Fix it.", tools, scripted_model, limit)
for m in r["messages"][1:]:
    view.message(m["role"], m["content"], "bad" if m["content"].startswith(("Error", "FAILED")) else "")
view.say(run_tests(files), "good" if "passed" in run_tests(files) else "bad")
```

## Where you see this in real products

Once you have built a tool-calling loop by hand, modern AI agents stop looking mysterious and start looking like concrete software architecture:

- **AI coding assistants.** Every time Claude Code, Cursor, or Codex searches a repo, edits a function, runs pytest, reads the stack trace, and tries again, it is running the exact loop you write here, and you will immediately understand why agents sometimes lose focus or spin in circles.
- **Support, research, and operations agents.** Swap out `read_file` and `edit_file` for `lookup_order`, `search_docs`, or `create_ticket`, and the same core runtime powers customer support, incident triage, and internal automation.
- **API contracts.** Concepts you see in provider docs (like `stop_reason: "tool_use"`, JSON tool schemas, `max_turns`, and `allowed_tools`) all map directly onto pieces of this loop.

## What to look for on an engineering team

Before you even open the source code of a production agent, ask to read three full conversation transcripts from real runs, including every tool call and tool response. Then audit the code for the four classic failure modes: loops with no hard step ceiling, tools that dump tens of thousands of tokens of raw output into context, unhelpful error messages that give the model no clue how to recover, and state-changing actions that execute without a clear permission check.

## Production stack, trade-offs, and what blows up

The pure-Python agent loop and path guard you build here power modern coding assistants; in production, teams never run model-generated tools directly on a host. They isolate them inside ephemeral `Docker` containers, `Firecracker` microVMs, `E2B`, `Modal`, or `Daytona` sandboxes with least-privilege, short-lived tokens. The trade-off is isolation versus ergonomics: remote microVMs shield secrets and host state from rogue commands, whereas local execution with strict allowlists and human approval prompts is faster and reaches local dev toolchains directly.

- **Running without hard step, token, and wall-clock ceilings:** a stuck agent repeats the same broken edit and test cycle for fifty turns, burning tens of dollars in cache-busted context per ticket.
- **Exposing host secrets or open network egress inside the sandbox:** a prompt injection hidden in an issue or dependency README exfiltrates `.env` credentials or triggers destructive git commands.
- **Dumping unclipped tool output into message history:** one huge test log or minified bundle fills the context window, causing compaction amnesia or `400` overflow crashes.
