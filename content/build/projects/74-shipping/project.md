---
title: From your laptop to real users
level: Large
summary: Take an AI service all the way from your laptop to live traffic. Wire up a real model API, validate config and secrets, add health probes and graceful shutdown, run CI checks, and roll out to 5% of users first with automatic rollback if errors spike.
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

## Where you see this in real products

Most AI projects do not fail at the model: they stall between "works on my laptop" and "stays healthy at noon on Tuesday with 400 concurrent users." Whether a team runs on Kubernetes, Cloud Run, Fly.io, Render, or GitHub Actions and Argo, the core machinery is always the same: safe secrets, health checks, graceful shutdown, migrations, CI gates, and canary rollouts.

## What to look for on an engineering team

Ship a tiny change in your first week (even fixing a log typo) and watch it travel all the way to production. Then ask two revealing questions: **how do we roll back a bad release, and when did someone last test it?**

## Production stack, trade-offs, and what blows up

The pure-Python service and release script you build here model config checks, graceful drains, and canary stages locally; production teams ship with **Docker**, **GitHub Actions**, and managed runtimes (**Cloud Run**, **Fly.io**, **ECS**) or **Kubernetes + Argo Rollouts**, pulling secrets from **AWS/GCP Secret Manager** or **Vault** and wiring **OpenTelemetry** metrics to rollback gates. PaaS platforms let small teams deploy safely in an afternoon, while Kubernetes buys GPU scheduling, VPC networking, and traffic splitting at real operational cost.

- **Hard-killing pods without graceful drain:** Sending `SIGKILL` mid-stream aborts 30-second SSE responses and leaves half-finished tool calls or orphaned database writes on every deploy.
- **Deploying without canary gates or prompt-regression CI:** Pushing a "harmless" prompt or model-version bump straight to 100% of users turns a subtle formatting bug into a global outage.
- **Missing upstream timeouts and max-token caps:** One hanging model API ties up every worker slot, starving health probes until the orchestrator enters an endless crash-restart loop.

## Connect a real model

With `MODEL=stand-in`, everything runs locally for free without internet. For a live model:

1. `pip install anthropic`
2. Create a key in the Claude Console and export it as `ANTHROPIC_API_KEY` (never commit it to git).
3. Set `MODEL=claude-opus-5-6` and run `python run.py ask "How do I ask for vacation?"`.

Calls are billed per token. This service limits output via `MAX_TOKENS`; set a spending cap in the Console too.

## What this version leaves out

A cloud account, HTTPS domain, and metrics dashboard. `python run.py files` writes a `Dockerfile` and GitHub workflow, so `docker build` works immediately.
