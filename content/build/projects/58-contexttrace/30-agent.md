---
title: An agent that searches more than once
stage: Give it hands
file: agent.py
node: agent
gives: Questions with several parts get several searches, within limits
prod: In talks and job ads this is "agentic RAG". Each extra search is another model call, so set a limit on the number of rounds.
deep: agent-loop#The loop, ready for production | tool-use#The model asks, your code acts | memory#Three places to remember | mcp#What travels over the wire
---
"How many days of leave do I get, and how large is the training budget?" So far, your code decides every step: search once, then answer. For a question like this, two searches would be better, and for another one perhaps three. You cannot know that in advance.

So let the **model** decide what to do next. It asks for a search, sees the result, and decides again. This is an [[agent]]. If the steps are fixed, it is called a [[workflow]]. An agent is more flexible, but also slower, more expensive and harder to predict. Use one only where you need it.

## The log is the memory

The model remembers nothing between two calls. So it gets the whole log each time: what was done, and what came out of it. `think(log)` returns the next action:

```python
script = iter([("search", "leave days"), ("search", "training budget"), ("answer", "25 days and $1,500.")])
think = lambda log: next(script)
data = {"leave days": "25 days", "training budget": "$1,500"}

log = []
while True:
    action, argument = think(log)
    if action == "answer":
        break
    log.append((action, argument, data[argument]))
print(log)
print(argument)
```

```output
[('search', 'leave days', '25 days'), ('search', 'training budget', '$1,500')]
25 days and $1,500.
```

Here the "model" is a prepared list. `next` takes out one entry at a time.

## What stops it?

This loop works as long as everything goes well. But a model can make mistakes that nobody thought of. Three of them are common:

- It **never stops**. So there must be a highest number of steps.
- It asks for a tool that **does not exist**, or the tool fails. That should not be the end. Write the error into the log, and the model can choose another way.
- It does **the same thing again and again**. Then do not run it, but tell it so.

```python
log = [("search", "leave days", "25 days")]
for call in [("search", "leave days"), ("search", "budget")]:
    print(call, "| already done:", any(done[:2] == call for done in log))
```

```output
('search', 'leave days') | already done: True
('search', 'budget') | already done: False
```

`done[:2]` are the first two parts of an entry, the tool and the argument.

```predict
Q: A colleague suggests: "Everybody is building agents. Let us send **all** questions to one." What do you say?
- Good idea, then we need only one way >> Then simple questions also get slow and expensive.
+ Most questions need one search. Only those with several parts go to the agent >> Use the simplest thing that works. The fixed way is faster, cheaper, and easier to test.
- Agents do not work >> They do, where the steps cannot be known in advance.
```

```build
=== task
Complete `run_agent(think, tools, most)`:

1. Do at most `most` steps. After that return `{"stop": "step_limit", "answer": None, "log": log}`.
2. If the same call is already in the log, do not run it. The result begins with `You already did this`.
3. If there is no such tool, the result begins with `Error` and names the ones that exist.
4. If the tool raises an exception, the result is `Error: Type: message`.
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

## What you have now

An agent within firm limits. Notice who does what: the model only writes the **name** of a tool, and your code decides whether to run it. All permissions are there, in ordinary code.

This agent only reads. If it is wrong, the worst result is a wrong sentence. That changes as soon as it may **do** something.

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

```work Sade, product
"Everyone's building [[agent|agents]]. Why is ours just a pipeline?"
- "We should rebuild it as an agent." >> For which question that it gets wrong today? Without one, you buy cost and surprises.
+ "Most questions need one search. The pipeline is faster, cheaper and testable. We hand only multi-part ones to an agent." >> Use the simplest thing that works, and [[model-routing|route]] the rest.
- "Agents don't work." >> They do, where the steps cannot be known beforehand and mistakes can be caught.
```
