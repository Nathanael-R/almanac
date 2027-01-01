---
title: A coding agent
level: Medium
summary: Claude Code and Cursor are built around a surprisingly simple idea: a model in a loop that can read files, change them and run tests. You build that loop, and everything that keeps it from doing damage.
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

## What you will build

An [[agent]] that repairs a bug by itself. It runs the tests, reads the code, changes it, and runs the tests again. In the end it shows you the change, and you decide whether it is written to your folder.

The "model" here is a prepared script in `workspace.py` that behaves like a real one, including a mistake on the way. So every run is the same, and costs nothing. Everything around it is real and would work with a real model.

## Before you start

You need functions, dictionaries and exceptions. **Chat client** helps, because an agent is a conversation too, and the lesson on ReAct in **Prompt lab** shows the same idea in a simpler form.

## How the lessons connect

1. **Tools.** Describe a function so that a model can use it (lesson 1), and write three tools that cannot do any harm (lesson 2).
2. **The loop.** Let the model call them until it is done (lesson 3).
3. **Control.** Ask before anything risky (lesson 4), and keep long tasks affordable (lesson 5).
4. **Real files.** Work on a copy (lesson 6), show the change (lesson 7), and put it all together (lesson 8).

## Why this matters at work

Replace "read a file" with "look up an order", and the same loop answers customers. Replace it with "search the web", and it does research. Whoever has built the loop once understands nearly every agent.

If you take over an agent, first read three complete conversations of real runs, with all tool calls. Then look for four things in the code. Is there a limit on the number of steps? Do tools return far too much text? Do error messages help the model? And can anything be changed without someone being asked?

## In production

At work, agents often run in a [[sandbox]]. That is a closed-off environment without passwords and without access to the network, because an agent runs code that nobody has read. On your own computer, you use something else: a list of what is allowed, and a question before anything risky.

What goes wrong most often:

- **No limit.** An agent repeats the same wrong change fifty times, and each step costs money.
- **Secrets within reach.** A sentence hidden in a text file talks the agent into sending your passwords somewhere.
- **Tools return everything.** A single huge log fills the whole memory of the conversation.
