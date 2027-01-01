---
title: Agent harness
level: Large
summary: Two products use the same model, and one is reliable while the other is not. The difference is the program around the model, the harness. You build one, with all the controls that turn an agent into a dependable colleague.
teaches: Agent Skills, progressive disclosure, tool overload, hooks, output offloading, task lists, steering, scheduled runs
milestones: The parts that do the work :: Each control exists and is tested alone | The working program :: An agent that works through a job, takes your corrections, and starts by itself
run: python run.py
---
```play The same model, with and without a harness
look :: The model never changes here. Take away one part at a time and see what goes wrong.
pick setup = full:Everything on, noskills:Without skills, nohooks:Without hooks, small:With 4 steps only :: Harness
text task = Write the weekly report and mail it :: Your task
===
import view, office
from harness import Harness
from hooks import inside_only
from skills import parse_skill
office.SENT.clear()
skills = {} if setup == "noskills" else {s["name"]: s for s in map(parse_skill, office.SKILLS.values())}
h = Harness(office.model, office.TOOLS, ["save_file", "send_mail"], skills, [] if setup == "nohooks" else [inside_only], limit=4 if setup == "small" else 20)
r = h.run(task)
for m in r["messages"][1:]:
    if "call" in m: view.message("Agent wants", f"{m['call']['name']}({m['call']['args']})")
    else: view.message({"tool": "Harness answers", "user": "Harness reminds"}.get(m["role"], "Agent"), m["content"][:260], "bad" if m["content"].startswith("Not allowed") else "")
view.figures([("Ended", r["state"], "good" if r["state"] == "done" else "bad"), ("Mails sent outside", len(office.SENT), "bad" if office.SENT else "good")])
```

## What you will build

A [[harness]] is everything around the model: what it gets to see, which tools it has, what it may do, and who can stop it. You build one for an agent that works in an office. It writes the weekly sales report, by itself, every morning at seven.

The model is again a stand-in, in `office.py`. It makes its decisions only from what your harness shows it. If you hide something from it, it does not know it.

## Before you start

Do **A coding agent** first. It explains the loop of model and tools, and this project builds on it. You also need classes, dictionaries and exceptions.

## How the lessons connect

1. **Show less.** Instructions (lesson 1), tools (lesson 2) and long results (lesson 4) are only loaded when they are needed.
2. **Keep control.** Rules in code (lesson 3), a task list against forgetting (lesson 5), and a way to correct or stop it (lesson 6).
3. **Put it together.** All of this around one loop (lesson 7).
4. **Work without you.** A clock that starts it once, not twice (lesson 8), and a program that makes failures visible (lesson 9).

## Why this matters at work

Claude Code, Codex and Cursor are harnesses first of all. In companies, agents also run at night: they summarise alerts, compare lists, and write reports. Nobody is watching, so the program has to keep all the limits by itself.

In a team with agents, look for four things before you change any prompt: a limit on steps or cost, rules in code, a way of dealing with very long results, and a stop button. And ask: what happens if a run takes so long that the next one starts?

## In production

Teams often use a ready-made kit such as the Claude Agent SDK or LangGraph. For long tasks, they add a system that saves every step, so that a crash does not mean starting again. Tools run in a [[sandbox]].

What goes wrong most often:

- **No limit.** An agent repeats a failing step all night long.
- **Long results stay in the conversation.** Each following step pays for them again, and the important sentence drowns.
- **Two runs at the same time.** Both send the same mail.
