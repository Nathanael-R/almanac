---
title: Agent harness
level: Large
summary: The language model is the engine, but the harness is the rest of the car: modular skills, on-demand tools, safety hooks, task tracking, human steering, and a scheduler that runs jobs while you sleep.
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

## Where you see this in real products

Two AI products powered by the exact same underlying model can feel worlds apart in reliability, and almost all of that difference lives in the harness wrapped around the model:

- **Interactive agent products.** Claude Code, Codex, and Cursor are harnesses first and foremost. Loading skills only when needed keeps context lean, offloading huge tool outputs to files prevents context collapse, and permission hooks catch risky commands before they run.
- **Unattended background agents.** Inside companies, scheduled agents wake up every morning to draft executive summaries, triage overnight alerts, or reconcile reports. Because no human is hovering over the keyboard during those runs, the harness has to enforce every boundary automatically.

## What to look for on an engineering team

When you step into a codebase running autonomous or semi-autonomous agents, locate four safety mechanisms before changing a single prompt: the **hard step or budget limit** that stops runaway loops, the **policy hooks** that can reject dangerous tool calls regardless of what the model asks, the **offloading strategy** for oversized tool responses, and the **kill switch or steering channel** a human can use mid-run. Then ask one operational question: *what happens if a scheduled run takes longer than expected and overlaps with the next one?* Any team that has lived through that collision will have a strong, immediate answer.

## Production stack, trade-offs, and what blows up

The pure-Python harness you build here keeps state in memory; production teams pair model SDKs (**Anthropic Agent SDK**, **OpenAI Agents SDK**, **LangGraph**) with durable execution engines like **Temporal**, **Inngest**, or **Trigger.dev** and isolated sandboxes (**E2B**, **Modal**, **Firecracker** microVMs) for tool execution. Lightweight in-process loops ship fast for interactive coding tools, whereas durable workflows and container isolation add operational overhead you quickly pay back once agents run unattended for hours or execute untrusted code.

- **Uncapped loops and missing step budgets:** A confused agent retrying a failing tool call burns hundreds of dollars in tokens overnight while hammering downstream APIs into rate-limit lockouts.
- **Dumping raw tool outputs into message history:** One 80 KB log file or HTML scrape blows past the context window, busts prompt caching on every subsequent turn, and causes the model to forget earlier instructions.
- **Overlapping scheduled runs without leases:** When a slow morning job collides with the next cron tick, two agents edit the same tickets, send duplicate emails, or corrupt shared state.
