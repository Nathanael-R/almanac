---
title: The agent loop
stage: The parts that do the work
file: loop.py
gives: An agent, in twenty lines
prod: Agent frameworks have a loop like this in the middle. Set the step limit with care. Each extra step sends the whole conversation again, so an agent that gets stuck can cost a lot.
deep: agent-loop#Build the loop once | agent-loop#Limits every loop needs | agent-loop#Reliability is multiplication
---
**What is an agent?** The word sounds mysterious, but the thing is simple: a model in a loop, with tools. You give it a task. It asks for a tool. Your code runs the tool and adds the result to the conversation. The model sees it, and asks for the next one. When it answers with ordinary text instead, it is done.

## One round

The model here is a function. It receives the conversation and returns one of two things: `{"tool": ..., "args": ...}` or `{"text": ...}`.

```python
from workspace import scripted_model

messages = [{"role": "user", "content": "Fix the failing test"}]
print(scripted_model(messages))
messages.append({"role": "tool", "content": "FAILED test_percent"})
print(scripted_model(messages))
```

```output
{'tool': 'run_tests', 'args': {}}
{'tool': 'read_file', 'args': {'path': 'src/price.py'}}
```

First it wants to run the tests. After it has seen the result, it wants to read a file.

To call a tool whose name is only known when the program runs, look it up in a dictionary. `**` passes the arguments by name:

```python
def greet(name, times=1):
    return " ".join([f"Hello {name}!"] * times)

tools = {"greet": greet}
reply = {"tool": "greet", "args": {"name": "Ada", "times": 2}}
print(tools[reply["tool"]](**reply["args"]))
```

```output
Hello Ada! Hello Ada!
```

## Errors belong in the conversation

If a tool fails, do not stop. Write the error into the conversation as its result. The model reads "found 0 times", looks at the file again, and tries once more. You would do the same.

## A limit, always

A confused model may go round in circles, and every round costs money. So the loop needs a highest number of steps. If it is reached, the result must say so honestly: not done.

```predict
Q: A tool raises an exception because the model mistyped a file name. What should the loop do?
- Stop and show the error >> Then every typing mistake ends the whole task.
+ Give the error text to the model as the result of the tool >> It reads "not found" and tries another way. Good error messages are part of the prompt.
- Ignore it and go on >> Then the model believes that it worked.
```

```build
=== task
`run_agent(task, tools, model, limit)` makes only one call to the model so far.

1. Repeat for at most `limit` steps, and call the model with all messages.
2. If the reply has no `"tool"`, add its text as an `assistant` message, and return `{"done": True, "messages": ..., "steps": ...}`.
3. Otherwise add an `assistant` message that describes the call. Run the tool, and add the result as a message with the role `tool`. An exception becomes the text `Error: Type: message`.
4. If the limit is reached, return with `done` set to `False`.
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

## What you have now

A real agent. In the experiment you see why limits and good tools matter so much. If every step succeeds in 95% of cases, a task of twenty steps works in only about a third.

At the moment it does whatever it likes. Some actions should not happen without asking you.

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
