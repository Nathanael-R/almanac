---
title: Let it search more than once
stage: Give it hands
file: agent.py
node: agent
gives: Questions with several parts get several searches, within limits
prod: In talks and job ads this is "agentic RAG". Each extra search is another model call, so set a limit on the number of rounds.
deep: agent-loop#The loop, ready for production | tool-use#The model asks, your code acts | memory#Three places to remember | mcp#What travels over the wire
---
Up to here your code decides every step: search, then answer. That is a [[workflow]]. In an [[agent]] the *model* decides the next step, sees the result, and decides again. It suits questions whose steps you cannot know in advance. It is also slower, dearer and harder to predict.

```play Let it run
look :: A loop has no natural end. What stops it here?
select plan = two searches, stuck in a loop, asks for a missing tool :: The model behaves like this
pick most = 6:6, 2:2, 10:10 :: Step limit
===
from agent import run_agent
import view
scripts = {"two searches": [("search", "leave days"), ("search", "training budget"), ("answer", "25 days and $1,500.")], "stuck in a loop": [("search", "leave days")] * 30, "asks for a missing tool": [("delete_all", "docs"), ("search", "leave days"), ("answer", "25 days.")]}
script = iter(scripts[plan])
try:
    r = run_agent(lambda log: next(script), {"search": lambda q: {"leave days": "25 days", "training budget": "$1,500"}.get(q, "nothing")}, most)
    for step in r["log"]:
        view.message(f"{step[0]}({step[1]})", step[2], "bad" if "error" in step[2].lower() or "already" in step[2].lower() else "")
    view.message("Result", f"{r['stop']}: {r['answer']}", "good" if r["stop"] == "answered" else "bad")
except Exception as e:
    view.say(f"The agent crashed: {type(e).__name__}: {e}", "bad")
```

```build
=== task
Finish the loop. `think(log)` returns `(tool, argument)` or `("answer", text)`. Run the tool and add `(tool, argument, result)` to the log. An unknown tool or a tool that fails becomes a **result** starting with `Error`. The same call a second time is not run: the result is `You already did this`. After `most` steps, stop with `"step_limit"`.
=== starter
def run_agent(think, tools: dict, most: int = 6) -> dict:
    log = []
    while True:
        action, argument = think(log)
        if action == "answer":
            return {"stop": "answered", "answer": argument, "log": log}
        result = tools[action](argument)
        log.append((action, argument, result))
=== lines
think(log) :: The model has no memory of its own. Each time it gets the whole log and chooses again. So the log *is* the agent's memory, and it grows with every step, which is why agents get slow and dear.
while True :: An agent without a limit is a bill without a limit. Production agents have four: steps, time, money, and the same action repeated.
tools[action] :: The model only writes the *name* of a tool. Your code decides whether to run it. That is the most important sentence about agents: every permission lives here, in ordinary code. **MCP** is a standard way to offer such tools to any agent.
result = :: A tool error is news, not a crash. "Error: no tool delete_all, available: search" lets the model correct itself, and it usually does.
=== check
Answers and keeps the log :: (lambda r: (r["stop"], r["answer"], len(r["log"])))(_go([("search", "a"), ("answer", "x")])) == ("answered", "x", 1)
Stops at the limit :: (lambda r: (r["stop"], len(r["log"])))(_go([("search", str(i)) for i in range(50)], 4)) == ("step_limit", 4) :: `for _ in range(most)`, and a return after the loop.
An unknown tool is an error result :: _go([("fly", "a"), ("answer", "x")])["log"][0][2].startswith("Error")
A crashing tool is an error result :: _go([("boom", "a"), ("answer", "x")])["log"][0][2].startswith("Error") :: `try` / `except Exception as e`.
A repeated call is not run again :: _count() == 1 :: Look for `(action, argument)` in the log first.
=== helpers
def _go(steps, most=6):
    it = iter(steps)
    return run_agent(lambda log: next(it), {"search": lambda q: f"found {q}", "boom": lambda q: 1 / 0}, most)
def _count():
    n = []
    it = iter([("s", "a"), ("s", "a"), ("answer", "x")])
    run_agent(lambda log: next(it), {"s": lambda q: (n.append(1), "r")[1]}, 6)
    return len(n)
=== hint
Four cases for `result`: already done, unknown tool, works, raises. After the `for`: `return {"stop": "step_limit", "answer": None, "log": log}`.
=== solution
def run_agent(think, tools: dict, most: int = 6) -> dict:
    log = []
    for _ in range(most):
        action, argument = think(log)
        if action == "answer":
            return {"stop": "answered", "answer": argument, "log": log}
        if any(done[:2] == (action, argument) for done in log):
            result = "You already did this. Use the earlier result or try something else."
        elif action not in tools:
            result = f"Error: there is no tool {action}. Available: {', '.join(tools)}"
        else:
            try:
                result = tools[action](argument)
            except Exception as e:
                result = f"Error: {type(e).__name__}: {e}"
        log.append((action, argument, result))
    return {"stop": "step_limit", "answer": None, "log": log}
```

```work Sade, product
"Everyone's building [[agent|agents]]. Why is ours just a pipeline?"
- "We should rebuild it as an agent." >> For which question that it gets wrong today? Without one, you buy cost and surprises.
+ "Most questions need one search. The pipeline is faster, cheaper and testable. We hand only multi-part ones to an agent." >> Use the simplest thing that works, and [[model-routing|route]] the rest.
- "Agents don't work." >> They do, where the steps cannot be known beforehand and mistakes can be caught.
```
