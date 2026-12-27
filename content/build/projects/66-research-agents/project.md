---
title: A team of research agents
level: Large
summary: Ask one agent to research an entire market and it will burn through its context window and lose the thread. Coordinate a team of agents instead, planning a task graph, dispatching focused briefs in parallel, and verifying every citation before synthesis.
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

## Where you see this in real products

Multi-agent orchestration earns its keep whenever a task is too broad for a single context window and naturally splits into independent research threads:

- **"Deep Research" experiences.** The long-running research modes in ChatGPT, Claude, Gemini, and Perplexity follow this exact pattern: an orchestrator breaks a broad question into sub-questions, fans out parallel workers to search and read sources, and synthesizes a cited report once stopping criteria are met.
- **Read-heavy analytical workflows.** Investment due diligence, academic literature reviews, competitive intelligence, and codebase-wide security audits all read huge volumes of material to produce one concise synthesis.
- **Agent orchestration frameworks.** Libraries like LangGraph, CrewAI, and provider agent SDKs give you state machines and concurrency primitives, while the hardest design decisions (how to slice work, verify sources, and know when to stop) remain yours.

## What to look for on an engineering team

Start with a healthy dose of skepticism: **does this workflow genuinely need multiple agents?** Multi-agent systems routinely burn five to ten times the tokens of a single well-prompted loop. Parallel workers shine when sub-tasks are independent and mostly read-only; they usually fight each other when multiple agents try to edit the same artifact simultaneously. When quality disappoints, inspect the **sub-task briefs** the orchestrator hands to each worker: vague, overlapping instructions cause far more muddled reports than weak underlying models do.

## Production stack, trade-offs, and what blows up

The pure-Python orchestrator you build here fans out over local documents; production multi-agent systems combine graph or workflow runtimes (**LangGraph**, **Temporal**, **Cloudflare Workflows**, or provider SDKs) with live search and scraping APIs (**Exa**, **Tavily**, **Brave Search**, **Firecrawl**) plus a shared artifact store (**S3/Postgres**) so workers pass compact summaries instead of raw pages. Multi-agent fan-out cuts wall-clock time on broad, read-heavy research, whereas a single well-tooled agent is dramatically cheaper, easier to debug, and avoids coordination drift on tightly coupled tasks.

- **Recursive fan-out without depth or token caps:** Workers spawning sub-workers to chase tangential citations trigger exponential token blowouts, turning a $0.30 query into a $40 bill that still times out.
- **Unverified synthesis ("citation laundering"):** When the synthesizer merges worker notes without checking that every claim traces to an actually fetched passage, plausible-sounding fabricated numbers and dead links slip into executive reports.
- **Redundant parallel searches:** Vague sub-task briefs send five agents scraping the same three articles, burning 5× the search quota while leaving entire angles of the question unresearched.
