---
title: A team of research agents
level: Large
summary: One agent that is to research a whole market loses track. So you let several work together. One plans, others read at the same time, code checks every source, and one report comes out.
teaches: Plans as graphs, orchestrator and workers, clear briefs, checking sources, rules for stopping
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

## What you will build

"Is the market for lamps worth entering?" To answer this, somebody has to find out how large it is, who the big companies are, and which rules apply. One agent that does all this alone reads for hours. Its [[context-window]] fills up, and by the end it has forgotten what it read at the beginning.

You build a team. An [[orchestrator]] divides the question into parts. Several workers read at the same time, each with its own task and its own budget. Your code then puts the findings together, throws out invented sources, and writes a report. In it you can also see where sources disagree, and what nobody found.

The internet is a make-believe one, in `library.py` and `web.py`. So you can see exactly what happens, and no worker costs money.

## Before you start

You should know what an [[agent]] is, for example from **A coding agent**. Otherwise you need only dictionaries, sets and functions.

## How the lessons connect

1. **Plan** (lesson 1): what can happen at the same time?
2. **Explain the task** (lesson 2): what does a worker need to know?
3. **Check the results** (lessons 3 and 4): does the source exist, and does it really say that?
4. **Stop** (lesson 5): when has enough been researched?
5. **The program** (lessons 6 to 8): one worker, the whole team, and the report.

## Why this matters at work

The "Deep Research" functions of ChatGPT, Claude, Gemini and Perplexity work in this way. So do tools that examine whole industries, court cases, or large programs.

But be sceptical at first. A team of agents often uses five to ten times as much as a single one. It is worthwhile if the parts are independent of each other, and if a lot has to be read. If several agents have to change the same thing, they get in each other's way.

## In production

For the procedure there are tools such as LangGraph or Temporal, and for searching the web services such as Exa, Tavily or Brave Search. The workers store what they have found in a common place, and send back only short summaries.

What goes wrong most often:

- **Vague tasks.** Five workers read the same three articles, and nobody looks at the rest.
- **Laundered sources.** A number gets a real link, but the page does not say that at all.
- **No limits.** Workers start more workers, and one question costs 40 dollars.
