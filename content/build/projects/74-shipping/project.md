---
title: From your laptop to real users
level: Large
summary: It works on your laptop. Now a hundred people are to use it, without you sitting beside them. You connect a real model and check the settings. You stop the program without losing an answer. And you release new versions in small steps, and go back if something is wrong.
teaches: A real model API, settings and secrets, health checks, graceful shutdown, database migrations, containers, CI/CD, canary releases, rollback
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

## What you will build

You have a small service that answers questions about the company. On your laptop it runs beautifully. Then comes the question: "Great, when can everybody use it?"

Between these two moments lies a whole profession. The key is missing on the server. The database has an old table. While you install the new version, thirty people lose their answer. And the new version has a mistake that you notice only when customers write to you.

You deal with all of this, one after the other. In the end, a release is a single command. It starts with 5% of the users, looks at the numbers, and goes back on its own if they are bad.

By default, a stand-in answers instead of a real model, so you can try everything for free. At the end you can connect a real one, without changing any code.

## Before you start

You should be confident with functions, classes and errors. It helps if you have seen SQL and a web service before. New words such as container or migration are explained when they appear.

## How the lessons connect

1. **Start properly** (lessons 1 and 2): check settings, and talk to a real model.
2. **Live with a platform** (3 and 4): say how you are, and stop politely.
3. **Change something** (5 to 7): the database, the decision to release, and the first 5%.
4. **Out to the users** (8 to 11): pack it, run it as a service, release it, and one command for each job.

## Why this matters at work

Most AI projects do not fail because of the model. They fail between "it runs here" and "it runs on Tuesday at noon with 400 people". Whoever can close this gap is needed in every team.

In your first week in a new job, change something tiny, and follow it all the way to the users. Then ask: how do we go back if a release is bad? And when did somebody last try this?

## In production

Small teams use platforms such as Cloud Run, Fly.io or Render, which take a lot of work off you. Larger ones run Kubernetes, with Argo Rollouts for releases in steps. Keys are in a secret manager, and GitHub Actions runs the checks.

What goes wrong most often:

- **Hard stops.** With each release, dozens of answers break off in the middle.
- **"It is only the prompt."** A changed sentence goes to everybody at once, and ten other programs can no longer read the answers.
- **No time limits.** A single hanging model call blocks everything, the platform thinks the server is dead, and restarts it again and again.

## Connect a real model

With `MODEL=stand-in`, everything runs free of charge and without the internet. For a real one:

1. `pip install anthropic`
2. Create a key in the Claude Console, and set it as the environment variable `ANTHROPIC_API_KEY`. Never put it into git.
3. Set `MODEL=claude-opus-5-6`, and call `python run.py ask "How do I ask for vacation?"`.

You pay per token. `MAX_TOKENS` limits the length of each answer. Also set a spending limit in the Console.

A cloud account, an address with HTTPS, and a page with graphs are not part of this project. But `python run.py files` writes a `Dockerfile` and a workflow for GitHub, with which you can go on.
