---
title: From your laptop to real users
level: Large
summary: You take a small AI service all the way out. It connects to a real model, reads its settings safely, says when it is ready, stops without cutting anybody off, passes automatic checks, and goes to 5% of the users first. A bad version takes itself back.
teaches: A real model API, configuration and secrets, health checks, graceful shutdown, database migrations, containers, CI/CD, canary releases, rollback
milestones: Fit for a server :: The service starts only when it can work, and stops without losing an answer | Out to the users :: A release is one command, and a bad one undoes itself before most people notice
run: python run.py demo
---
```play Release a new version
pick new = 1.5:A good version, 1.6:Has a bug: 6% errors, 1.7:Does not even start :: Release
look :: Watch how many people meet the bug. Without the 5% step it would be everybody.
===
import view, world
from releasetrain import release
r = release(new, "1.4", world.traffic)
view.table(["Traffic to the new one", "Requests", "Errors", "Decision"], [(f"{s['percent']}%", s["new"]["n"], f"{s['new']['errors'] / max(1, s['new']['n']):.1%}", s["verdict"]) for s in r["stages"]] or [("0%", 0, "–", "smoke test failed")])
view.figures([("Running now", r["running"], "good" if r["running"] == new else ""), ("People who met an error in the new one", sum(s["new"]["errors"] for s in r["stages"]))])
```

## Where you meet it

- **Everywhere.** Most AI projects do not fail at the model. They fail between "works on my laptop" and "works on Tuesday at noon with 400 people".
- **The words change, the parts do not**: Docker, Kubernetes, Cloud Run, Fly, Render, GitHub Actions, Argo.

## If you join a team that uses it

Release something tiny in your first week, a spelling mistake is enough. You will learn more than from any document. Then ask: **how do we go back, and who has tried it this month?**

## Connect a real model

With `MODEL=stand-in` everything runs for free and without internet. For the real thing:

1. `pip install anthropic`
2. Get an API key in the Claude Console and put it into the environment as `ANTHROPIC_API_KEY`. Never into a file that goes into git.
3. Set `MODEL=claude-opus-5-6` and run `python run.py ask "How do I ask for vacation?"`.

Calls are billed by use. This service has a limit per answer (`MAX_TOKENS`). Set a spending limit in the Console too.

## What this one leaves out

A real cloud account, a domain with HTTPS, and a dashboard. `python run.py files` writes a `Dockerfile` and a GitHub workflow. With Docker installed, `docker build` works on this folder as it is.
