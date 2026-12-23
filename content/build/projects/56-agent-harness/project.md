---
title: Agent harness
level: Large
summary: The model is the engine. The harness is the rest of the car: skills, tools on demand, hooks, a task list, a brake, and a clock that starts it at seven in the morning.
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

## Where you meet it

- **Claude Code, Codex, Cursor** are harnesses. Two products with the same model feel different because of the parts you build here.
- **Inside companies**: an assistant that prepares reports at night, sorts tickets, or checks documents. Nobody watches it, so the harness must.

## If you join a team that uses it

Find four things first: the **limit** on steps, the **hooks** that can say no, the place where **long results** go, and how a person **stops** a run. Then ask what happens if two scheduled runs overlap. Teams that have had that accident answer at once.
