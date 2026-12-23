---
title: A coding agent
level: Medium
summary: Claude Code, Cursor and the rest are a loop around a model with a handful of tools. Build that loop, with the parts that keep it from wrecking your files.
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

## Where you meet it

- **Coding assistants** that you use every day. After this project you can guess what they are doing, and why they sometimes go in circles.
- **Support, research and operations agents**: same loop, different tools.
- **`stop_reason: "tool_use"`** in API responses, and settings such as `max_turns` or `allowed_tools`.

## If you join a team that uses it

Read three complete transcripts before reading any code. Then look for the four things that go wrong: no limit on steps, tools that return walls of text, errors the model cannot learn from, and write actions without permission.
