---
title: A team of research agents
level: Large
summary: "Write me a report about this market." One agent takes forever and gets lost. Several can work at once, if somebody plans, splits, and checks what they bring back.
teaches: Task graphs, orchestrator and workers, briefs, source checking, stopping rules
milestones: The parts that do the work :: Work is planned, split and checked | The working program :: A whole team researches and writes one report
run: python run.py
brief: research-agent
---
```play Plan the work
look :: A second agent helps. When does one more change nothing?
pick workers = 3:3, 1:1, 2:2, 5:5 :: Agents at once
===
minutes = 4
from planning import waves
from library import PLAN, FOUND, PAGES
from sources import merge_claims
import view, math
t = 0; lanes = []
for group in waves(PLAN):
    for i in range(0, len(group), workers):
        for j, task in enumerate(group[i:i + workers]): lanes.append((f"Agent {j + 1}", t, t + minutes, task))
        t += minutes
view.lanes(lanes, title=f"Finished after {t} minutes instead of {len(PLAN) * minutes}")
r = merge_claims(FOUND, PAGES)
view.message("Report", "\n".join(r["lines"]) + "\n\n" + "\n".join(f"[{i + 1}] {u}" for i, u in enumerate(r["sources"])))
view.say(f"{len(r['dropped'])} claim thrown out: its source was never opened.", "bad" if r["dropped"] else "")
```

## Where you meet it

- **"Deep research"** in ChatGPT, Claude, Gemini and Perplexity.
- **Due diligence, literature reviews, competitor reports**: work that reads much and writes little.
- **Frameworks** such as LangGraph, CrewAI or an agents SDK. They give you the graph. The four questions of this project remain yours.

## If you join a team that uses it

First ask whether it needs several agents at all. They use many times the tokens of one. It pays when the parts are **independent** and mostly reading. It rarely pays when several would *write* the same thing. Then read the briefs the main agent hands out: vague briefs cause most bad reports.
