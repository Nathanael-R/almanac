---
title: The loop
stage: The parts that do the work
file: loop.py
gives: An agent, in twenty lines
prod: Every framework marketed as an "agent platform" has this exact twenty-line loop at its core. In production, its step limit is your single most important safety dial, because every extra step resends the entire growing transcript and bills you for it.
deep: agent-loop#Build the loop once | agent-loop#Limits every loop needs | agent-loop#Reliability is multiplication
---
**What is an [[agent]]?** Strip away the hype and it is surprisingly plain: a language model running inside a loop with a handful of tools. You hand the model a goal; if it asks to call a tool, your code runs that tool, appends the output back into the conversation, and asks the model what to do next. When it finally replies with ordinary text instead of a tool call, the loop ends.

Two habits make this loop reliable in practice. First, always enforce a strict step cap so a confused agent cannot spin forever burning your API budget. Second, treat tool errors (a mistyped filename or an ambiguous edit) not as fatal crashes, but as plain feedback returned to the model so it can read the error and try a smarter next step.

```predict
Q: A tool raises an exception. What should the loop do?
- Stop and show the error >> Then every typo in a file name ends the whole task.
+ Give the error text to the model as the tool's result >> It reads "not found" and tries another way, as you would. Good error messages are part of the prompt.
- Ignore it and go on >> The model then assumes that it worked.
```

```build
=== task
`model(messages)` returns `{"tool", "args"}` or `{"text"}`. Run up to `limit` model calls. Record each tool request as an `assistant` message and each result as a `tool` message. Return `{"done", "messages", "steps"}`, with `done` False if the limit was hit.
=== starter
def run_agent(task: str, tools: dict, model, limit: int = 20) -> dict:
    messages = [{"role": "user", "content": task}]
    reply = model(messages)
    messages.append({"role": "assistant", "content": reply.get("text", "")})
    return {"done": True, "messages": messages, "steps": 1}
=== lines
reply = model(messages) :: One call, then finished. The loop starts here: `for step in range(1, limit + 1)`. Without a limit, an agent that is confused stays confused until your budget is gone.
reply.get("text", "") :: Two kinds of reply. With text, you are done. With a tool: look it up, call `tools[name](**args)`, and add the result. An unknown tool name is also just an error to report back.
=== check
Finishes the job :: run_agent("Fix it", _tools()[0], scripted_model)["done"] and "passed" in _after()
Errors go back to the model :: any("Error" in m["content"] and "0 times" in m["content"] for m in run_agent("Fix it", _tools()[0], scripted_model)["messages"])
Respects the limit :: run_agent("x", {"t": lambda: "ok"}, lambda m: {"tool": "t", "args": {}}, 5)["steps"] == 5 and not run_agent("x", {"t": lambda: "ok"}, lambda m: {"tool": "t", "args": {}}, 5)["done"]
Unknown tools do not crash :: "Error" in run_agent("x", {}, _once("nope"), 5)["messages"][2]["content"]
=== helpers
from tools import make_tools
from workspace import FILES, scripted_model, run_tests
def _tools():
    f = dict(FILES); return make_tools(f, lambda: run_tests(f)), f
def _after():
    t, f = _tools(); run_agent("Fix it", t, scripted_model); return run_tests(f)
def _once(name): return lambda m: {"tool": name, "args": {}} if len(m) == 1 else {"text": "ok"}
=== hint
`try: result = str(tools[name](**args))` and `except Exception as e: result = f"Error: {type(e).__name__}: {e}"`.
=== solution
def run_agent(task: str, tools: dict, model, limit: int = 20) -> dict:
    messages = [{"role": "user", "content": task}]
    for step in range(1, limit + 1):
        reply = model(messages)
        if "tool" not in reply:
            messages.append({"role": "assistant", "content": reply["text"]})
            return {"done": True, "messages": messages, "steps": step}
        messages.append({"role": "assistant", "content": f"{reply['tool']}({reply['args']})"})
        try:
            result = str(tools[reply["tool"]](**reply["args"]))
        except Exception as e:
            result = f"Error: {type(e).__name__}: {e}"
        messages.append({"role": "tool", "content": result})
    return {"done": False, "messages": messages, "steps": limit}
```

```play Small errors multiply
look :: Even a very good step fails often when there are many of them.
pick sure = 97:97%, 90:90%, 99.5:99.5% :: Each step works
range steps = 1 60 1 20 :: Steps in the task
===
import view
p = (sure / 100) ** steps
view.bars([("One step", sure / 100, f"{sure:.0f}%"), ("The whole task", p, f"{p:.0%}", "good" if p > .8 else "bad")])
view.say("This is why agents need something to check against, such as tests. A check turns a mistake into one more step instead of a failure.")
```
