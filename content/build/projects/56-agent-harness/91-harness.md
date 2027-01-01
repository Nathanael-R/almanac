---
title: Put all controls around one loop
stage: The working program
file: harness.py
gives: All controls around one loop
prod: Open the code of any open-source agent and look for these steps: list the tools, ask the model, check the rules, run the tool, shorten the history, go again.
deep: harness#What a harness does | agent-loop#The loop, ready for production
---
The loop is still the one from the coding agent: ask the model, run the tool, add the result. What is new is that each control gets its place in it. And the place matters:

| When | What |
|---|---|
| between two steps | read the inbox: new messages, or stop |
| before asking the model | collect its instructions and the visible tools |
| before a tool | hooks: is it allowed? |
| after a tool | hooks again, then move long results into a file |
| when the model says "done" | is anything left on the task list? |

## A refusal is information

If a hook refuses, the run must not die of it. The model gets the reason as the result of the tool, and can look for another way. The same applies to errors. So `use` **never** raises an exception. It always returns a text:

```python
def use(name, allowed):
    if name not in allowed:
        return f"Not allowed: {name} may not be used here. Save a file instead."
    try:
        return str(1 / 0)
    except Exception as e:
        return f"Error: {e}"

print(use("send_mail", ["save_file"]))
print(use("save_file", ["save_file"]))
```

```output
Not allowed: send_mail may not be used here. Save a file instead.
Error: division by zero
```

## Two traps of combined parts

Each part works alone. Together, two new problems appear.

**A file about a file.** The agent opens a saved file with `read_file`. The answer is long. So it is saved in a new file, with a note. The agent opens that one, and so on. Results of `read_file` and `find` must therefore not be moved again.

**An endless argument.** The model says "finished", and your harness says "two tasks are still open". The model says "finished" again. So you ask only **once**. A variable remembers that:

```python
reminded = False
for said in ["finished", "finished"]:
    if not reminded:
        reminded = True
        print("model:", said, "| harness: two tasks are still open")
        continue
    print("model:", said, "| harness: all right, I accept that")
```

```output
model: finished | harness: two tasks are still open
model: finished | harness: all right, I accept that
```

```predict
Q: Why does the harness look into the inbox **between** two steps, and not at any time?
- Because it is easier to write >> It is, but there is a better reason.
+ Because in the middle of a step, a request is waiting for its answer >> A message from the user in between would tear the two apart, and providers refuse that.
- Because users are not in a hurry >> They are, especially with the stop button. But one step rarely takes long.
```

```build
=== task
Three lines are wrong:

1. In `use`, return `Not allowed: ...` instead of raising an exception.
2. Return the results of `read_file` and `find` without shortening them.
3. In `run`, remind the model about open tasks only if you have not done so before.
=== starter
from hooks import after, before
from offload import find, read_part, shorten
from skills import catalogue, open_skill
from steering import Inbox, mend
from tasklist import Tasks
from toolbox import Toolbox

class Harness:
    def __init__(self, model, tools: dict, core: list[str], skills: dict, before_hooks: list = (), after_hooks: list = (), limit: int = 20):
        self.model, self.box, self.skills, self.limit = model, Toolbox(tools, core), skills, limit
        self.before_hooks, self.after_hooks = before_hooks, after_hooks
        self.files, self.inbox, self.tasks = {}, Inbox(), Tasks()
        self.own = {
            "search_tools": self.box.search,
            "read_skill": lambda name: open_skill(self.skills, name),
            "tasks": self.tasks.put,
            "read_file": lambda path, start=1, lines=20: read_part(self.files, path, start, lines),
            "find": lambda path, word: find(self.files, path, word),
            "save_file": self.save,
        }

    def save(self, path: str, text: str) -> str:
        self.files[path] = text
        return f"Saved {path}"

    def system(self) -> str:
        return f"You work in an office. Skills, open one with read_skill when it fits:\n{catalogue(self.skills)}"

    def use(self, name: str, args: dict) -> str:
        args, reason = before(self.before_hooks, name, args)
        if reason:
            raise PermissionError(reason)
        try:
            result = str(self.own[name](**args)) if name in self.own else self.box.call(name, args)
            result = after(self.after_hooks, name, result)
        except Exception as e:
            return f"Error: {e}"
        if False:
            return result
        return shorten(result, self.files)

    def run(self, task: str) -> dict:
        messages, reminded = [{"role": "user", "content": task}], False
        for step in range(1, self.limit + 1):
            news = self.inbox.take()
            messages += [{"role": "user", "content": text} for text in news["texts"]]
            if news["stop"]:
                return {"state": "stopped", "text": "", "messages": mend(messages)}
            reply = self.model(self.system(), messages, [*self.own, *self.box.menu()])
            if "tool" not in reply:
                messages.append({"role": "assistant", "content": reply["text"]})
                if self.tasks.left():
                    reminded = True
                    messages.append({"role": "user", "content": f"Still open: {', '.join(self.tasks.left())}. Finish it, or say why not."})
                    continue
                return {"state": "done", "text": reply["text"], "messages": messages}
            messages.append({"role": "assistant", "content": "", "call": {"id": step, "name": reply["tool"], "args": reply["args"]}})
            messages.append({"role": "tool", "id": step, "content": self.use(reply["tool"], reply["args"])})
        return {"state": "limit", "text": "", "messages": messages}
=== lines
if False: :: The agent reads a saved file, the answer is long, so it is saved in a new file. It reads that one. You get the idea.
raise PermissionError(reason) :: The rule was right, and the whole run dies of it. Tell the model why, so that it can find another way.
if self.tasks.left(): :: Two stubborn machines, one saying "finished", the other "still open", until the limit.
=== check
Does the whole job :: _run()[0]["state"] == "done" and "sales of" in _run()[1].files["report.txt"]
Takes the real total :: str(_total()) in _run()[1].files["report.txt"]
Rules hold, work goes on :: _run([inside_only], "Write the weekly report and mail it")[0]["state"] == "done" and any(m["content"].startswith("Not allowed") for m in _run([inside_only], "Write the weekly report and mail it")[0]["messages"])
Reminds only once :: _stubborn() == ("done", 1)
Listens between steps :: "French" in _steered()
Stops cleanly :: _stopped() == ("stopped", True)
Has a limit :: _run(limit=3)[0]["state"] == "limit"
Reading a saved file is not saved again :: len([p for p in _reader().files if p.startswith("out/")]) == 1
=== helpers
import office
from hooks import inside_only
from skills import parse_skill
S = {s["name"]: s for s in map(parse_skill, office.SKILLS.values())}
def _h(model=office.model, hooks=(), limit=20): return Harness(model, office.TOOLS, ["save_file", "send_mail"], S, list(hooks), limit=limit)
def _run(hooks=(), task="Write the weekly report", limit=20): h = _h(hooks=hooks, limit=limit); return h.run(task), h
def _total(): return sum(20 + i * 7 % 90 for i in range(120))
def _stubborn():
    h = _h(lambda s, m, t: {"tool": "tasks", "args": {"items": [["a", "open"]]}} if len(m) == 1 else {"text": "finished"}); r = h.run("x")
    return r["state"], sum(m["content"].startswith("Still open") for m in r["messages"])
def _steered():
    h = _h()
    def m(s, ms, t):
        if len(ms) == 3: h.inbox.say("In French please")
        return office.model(s, ms, t)
    h.model = m; h.run("Write the weekly report"); return h.files["report.txt"]
def _stopped():
    h = _h()
    def m(s, ms, t): h.inbox.stop(); return {"tool": "tasks", "args": {"items": []}}
    h.model = m; r = h.run("x"); return r["state"], sum("call" in x for x in r["messages"]) == sum(x["role"] == "tool" for x in r["messages"])
def _reader():
    def m(s, ms, t):
        if len(ms) == 1: return {"tool": "search_tools", "args": {"words": "sales rows"}}
        if len(ms) == 3: return {"tool": "sales_rows", "args": {}}
        if len(ms) == 5: return {"tool": "read_file", "args": {"path": __import__("re").search(r"out/\w+.txt", ms[-1]["content"])[0], "lines": 100}}
        return {"text": "ok"}
    h = _h(m); h.run("x"); return h
=== hint
The harness has tools of its own: `search_tools`, `read_skill`, `tasks`, `read_file`, `find`. Look there first, then in the toolbox.
=== solution
from hooks import after, before
from offload import find, read_part, shorten
from skills import catalogue, open_skill
from steering import Inbox, mend
from tasklist import Tasks
from toolbox import Toolbox

class Harness:
    def __init__(self, model, tools: dict, core: list[str], skills: dict, before_hooks: list = (), after_hooks: list = (), limit: int = 20):
        self.model, self.box, self.skills, self.limit = model, Toolbox(tools, core), skills, limit
        self.before_hooks, self.after_hooks = before_hooks, after_hooks
        self.files, self.inbox, self.tasks = {}, Inbox(), Tasks()
        self.own = {
            "search_tools": self.box.search,
            "read_skill": lambda name: open_skill(self.skills, name),
            "tasks": self.tasks.put,
            "read_file": lambda path, start=1, lines=20: read_part(self.files, path, start, lines),
            "find": lambda path, word: find(self.files, path, word),
            "save_file": self.save,
        }

    def save(self, path: str, text: str) -> str:
        self.files[path] = text
        return f"Saved {path}"

    def system(self) -> str:
        return f"You work in an office. Skills, open one with read_skill when it fits:\n{catalogue(self.skills)}"

    def use(self, name: str, args: dict) -> str:
        args, reason = before(self.before_hooks, name, args)
        if reason:
            return f"Not allowed: {reason}"
        try:
            result = str(self.own[name](**args)) if name in self.own else self.box.call(name, args)
            result = after(self.after_hooks, name, result)
        except Exception as e:
            return f"Error: {e}"
        if name in ("read_file", "find"):
            return result
        return shorten(result, self.files)

    def run(self, task: str) -> dict:
        messages, reminded = [{"role": "user", "content": task}], False
        for step in range(1, self.limit + 1):
            news = self.inbox.take()
            messages += [{"role": "user", "content": text} for text in news["texts"]]
            if news["stop"]:
                return {"state": "stopped", "text": "", "messages": mend(messages)}
            reply = self.model(self.system(), messages, [*self.own, *self.box.menu()])
            if "tool" not in reply:
                messages.append({"role": "assistant", "content": reply["text"]})
                if self.tasks.left() and not reminded:
                    reminded = True
                    messages.append({"role": "user", "content": f"Still open: {', '.join(self.tasks.left())}. Finish it, or say why not."})
                    continue
                return {"state": "done", "text": reply["text"], "messages": messages}
            messages.append({"role": "assistant", "content": "", "call": {"id": step, "name": reply["tool"], "args": reply["args"]}})
            messages.append({"role": "tool", "id": step, "content": self.use(reply["tool"], reply["args"])})
        return {"state": "limit", "text": "", "messages": messages}
```

## What you have now

A complete harness. Open the code of any known agent, and you will recognise these places. In the experiment, correct the agent while it is working.

So far, somebody has to start it. The report should be ready before anybody comes to the office.

```play Correct it while it works
look :: Your sentence arrives after the third step. The work so far is kept.
text words = In French please :: You say
check brake = off :: Press Stop instead
===
import view, office
from harness import Harness
from skills import parse_skill
h = Harness(office.model, office.TOOLS, ["save_file"], {s["name"]: s for s in map(parse_skill, office.SKILLS.values())})
def watched(system, messages, menu):
    if len(messages) == 5: h.inbox.stop() if brake else h.inbox.say(words)
    return office.model(system, messages, menu)
h.model = watched; r = h.run("Write the weekly report")
for m in r["messages"]: view.message({"user": "You or harness", "tool": "Result", "assistant": "Agent"}[m["role"]], f"{m['call']['name']}" if "call" in m else m["content"][:160])
view.figures([("Ended", r["state"]), ("report.txt", h.files.get("report.txt", "not written"))])
```
