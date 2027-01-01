---
title: One command for each job
stage: Out to the users
file: cli.py
gives: The commands that you, the pipeline and the platform all use
prod: If you and GitHub Actions run the same commands for migrations, checks and evals, you'll hear "it works on my laptop" a lot less. It also means nobody forgets a step.
deep: deployment#Evaluation in CI
---
Three different users need the same functions: you on your laptop, the pipeline at GitHub, and the platform. If each of them has its own scripts, they drift apart, and you hear "but it worked on my computer" again. So there is **one** program with a command for each job:

| Command | Who uses it |
|---|---|
| `ask`, `demo` | you, for trying it out |
| `check` | you before pushing, and the pipeline at every change |
| `release VERSION` | the release |
| `files` | writes the `Dockerfile` and the workflow |
| `serve` | the platform |

## The heart is `check`

It asks a few questions whose answers are known, calls your `may_release`, and looks at the `Dockerfile`:

```python
from cli import check
from world import FakeClient

print("good model:  ", check(FakeClient()))
print("broken model:", check(FakeClient(text="Bananas.")))
```

```output
good model:   []
broken model: ['evaluation 0% is below 85%', 'evaluation fell from 100% to 0%']
```

An empty list means that everything is fine. That is a pleasant form for checks: you can put several lists together with `+`.

## How does the pipeline find out?

It cannot read. It starts your program and looks at the exit code. With 0 the merge button turns green, with everything else it stays grey:

```python
for problems in [[], ["evaluation 0% is below 85%"]]:
    print(problems, "->", 1 if problems else 0)
```

```output
[] -> 0
['evaluation 0% is below 85%'] -> 1
```

This is the most frequent mistake in such programs. They print a long list of problems, end with 0, and nobody notices for weeks.

```predict
Q: The command `check` runs in the pipeline, and prints "3 problems found". The exit code is 0. What happens to the change?
- It is stopped, because there are problems >> Who reads this text?
+ It is merged, and everybody thinks it was checked >> This is worse than no check at all, because now people rely on it.
- The pipeline asks somebody >> It does not ask. It compares a number.
```

```build
=== task
1. `main` catches the wrong kind of error from `load_config`. Wrong settings are a `ValueError`. Then the text is printed, and the program returns 2.
2. `check` always returns 0. If there are problems, it has to be 1.
=== starter
import os
import sqlite3
from appconfig import load_config
from container import DOCKERFILE, WORKFLOW, dockerfile_problems
from provider import make_client
from releasegate import may_release
from releasetrain import release
from service import App, serve
from world import traffic

CASES = {"How do I ask for vacation?": "HR portal", "I forgot my password": "login page",
         "I am ill today": "team lead", "Where do I hand in train tickets?": "ten days"}
USAGE = """python run.py demo                everything once
python run.py ask "QUESTION"      one question
python run.py check               what the pipeline runs
python run.py release 1.5         roll out a version (1.6 has a bug, 1.7 does not start)
python run.py files               write Dockerfile, workflow and requirements.txt
python run.py serve               start the web service on port 8080"""

def check(client) -> list[str]:
    app = App(load_config({}), client, sqlite3.connect(":memory:"))
    answers = {q: app.handle("POST", "/answer", {"question": q}) for q in CASES}
    crashed = sum(status == 500 for status, _ in answers.values())
    passed = {q: CASES[q] in body.get("answer", "") for q, (_, body) in answers.items()}
    _, reasons = may_release(crashed, passed, {q: True for q in CASES})
    return reasons + [f"Dockerfile: {p}" for p in dockerfile_problems(DOCKERFILE)]

def show_release(version: str) -> int:
    result = release(version, "1.4", traffic)
    for s in result["stages"]:
        print(f"{s['percent']:>4}%  {s['new']['n']:>5} requests  {s['new']['errors']:>3} errors  {s['verdict']}")
    print(f"Running now: {result['running']}")
    return 0 if result["running"] == version else 1

def main(argv: list[str], env=None) -> int:
    env = os.environ if env is None else env
    if argv == ["files"]:
        os.makedirs(".github/workflows", exist_ok=True)
        for name, text in (("Dockerfile", DOCKERFILE), (".github/workflows/check.yml", WORKFLOW), ("requirements.txt", "anthropic>=2\n")):
            with open(name, "w", encoding="utf-8") as file:
                file.write(text)
            print("wrote", name)
        return 0
    if len(argv) == 2 and argv[0] == "release":
        return show_release(argv[1])
    try:
        config = load_config(env)
    except KeyError as problem:
        print(problem)
        return 2
    if argv == ["check"]:
        problems = check(make_client(config))
        print("\n".join(problems) or "All checks pass.")
        return 0
    if len(argv) == 2 and argv[0] == "ask":
        status, body = App(config, make_client(config), sqlite3.connect(":memory:")).handle("POST", "/answer", {"question": argv[1]})
        print(body.get("answer") or body["error"])
        return 0 if status == 200 else 1
    if argv == ["demo"]:
        main(["ask", "How do I ask for vacation?"], {})
        for version in ("1.5", "1.6"):
            print(f"\nRelease {version}")
            show_release(version)
        return 0
    if argv == ["serve"]:
        serve(App(config, make_client(config), sqlite3.connect("answers.db", check_same_thread=False)), int(env.get("PORT", "8080")))
        return 0
    print(USAGE)
    return 2
=== lines
return 0 :: The list of problems is printed, and the pipeline goes on, because 0 means "all fine".
except KeyError as problem: :: Wrong settings are a `ValueError` with a clear text. Print that, not twenty lines of Python.
=== check
All is well :: check(FakeClient()) == []
Finds a worse model :: any("evaluation" in p for p in check(FakeClient(text="Bananas."))) and main(["check"], {}) == 0
The pipeline stops :: _bad() == 1 :: return 1 when there are problems
Wrong settings are explained :: main(["ask", "vacation?"], {"TIMEOUT": "soon"}) == 2 :: `except ValueError`
Asks a question :: main(["ask", "How do I ask for vacation?"], {}) == 0
A bad release reports itself :: main(["release", "1.6"], {}) == 1 and main(["release", "1.5"], {}) == 0
The demo runs :: main(["demo"], {}) == 0
Unknown command :: main([], {}) == 2
=== helpers
from world import FakeClient
def _bad():
    g = main.__globals__; old = g["make_client"]; g["make_client"] = lambda c: FakeClient(text="Bananas.")
    try: return main(["check"], {})
    finally: g["make_client"] = old
=== hint
`return 1 if problems else 0`, and catch `ValueError` from `load_config`.
=== solution
import os
import sqlite3
from appconfig import load_config
from container import DOCKERFILE, WORKFLOW, dockerfile_problems
from provider import make_client
from releasegate import may_release
from releasetrain import release
from service import App, serve
from world import traffic

CASES = {"How do I ask for vacation?": "HR portal", "I forgot my password": "login page",
         "I am ill today": "team lead", "Where do I hand in train tickets?": "ten days"}
USAGE = """python run.py demo                everything once
python run.py ask "QUESTION"      one question
python run.py check               what the pipeline runs
python run.py release 1.5         roll out a version (1.6 has a bug, 1.7 does not start)
python run.py files               write Dockerfile, workflow and requirements.txt
python run.py serve               start the web service on port 8080"""

def check(client) -> list[str]:
    app = App(load_config({}), client, sqlite3.connect(":memory:"))
    answers = {q: app.handle("POST", "/answer", {"question": q}) for q in CASES}
    crashed = sum(status == 500 for status, _ in answers.values())
    passed = {q: CASES[q] in body.get("answer", "") for q, (_, body) in answers.items()}
    _, reasons = may_release(crashed, passed, {q: True for q in CASES})
    return reasons + [f"Dockerfile: {p}" for p in dockerfile_problems(DOCKERFILE)]

def show_release(version: str) -> int:
    result = release(version, "1.4", traffic)
    for s in result["stages"]:
        print(f"{s['percent']:>4}%  {s['new']['n']:>5} requests  {s['new']['errors']:>3} errors  {s['verdict']}")
    print(f"Running now: {result['running']}")
    return 0 if result["running"] == version else 1

def main(argv: list[str], env=None) -> int:
    env = os.environ if env is None else env
    if argv == ["files"]:
        os.makedirs(".github/workflows", exist_ok=True)
        for name, text in (("Dockerfile", DOCKERFILE), (".github/workflows/check.yml", WORKFLOW), ("requirements.txt", "anthropic>=2\n")):
            with open(name, "w", encoding="utf-8") as file:
                file.write(text)
            print("wrote", name)
        return 0
    if len(argv) == 2 and argv[0] == "release":
        return show_release(argv[1])
    try:
        config = load_config(env)
    except ValueError as problem:
        print(problem)
        return 2
    if argv == ["check"]:
        problems = check(make_client(config))
        print("\n".join(problems) or "All checks pass.")
        return 1 if problems else 0
    if len(argv) == 2 and argv[0] == "ask":
        status, body = App(config, make_client(config), sqlite3.connect(":memory:")).handle("POST", "/answer", {"question": argv[1]})
        print(body.get("answer") or body["error"])
        return 0 if status == 200 else 1
    if argv == ["demo"]:
        main(["ask", "How do I ask for vacation?"], {})
        for version in ("1.5", "1.6"):
            print(f"\nRelease {version}")
            show_release(version)
        return 0
    if argv == ["serve"]:
        serve(App(config, make_client(config), sqlite3.connect("answers.db", check_same_thread=False)), int(env.get("PORT", "8080")))
        return 0
    print(USAGE)
    return 2
```

## What you have built

A service that you can give to others with a clear conscience. It starts only with correct settings, says how it is, stops politely, takes its database along, and releases itself step by step.

Download the project, and call `python run.py release 1.6`. Watch how it goes back. If you like, connect a real model. In the introduction to the project it says how.

With this, the large projects are finished. The four that follow are for experts, and each goes deep in one place. The first asks: what do you do when a good prompt is no longer enough? You **fine-tune a model** of your own.

```work Friday, 16:40
"It's a tiny change, just the prompt. Can we skip the canary and go to 100%?"
- "It's only text, so yes." >> In an AI system the prompt is code. A changed sentence can break the JSON that ten other programs read.
+ "It takes 20 minutes through the train. If it's really urgent, we go to 5% now and I'll watch it." >> Same path for small and big. The path is quick because it is always used.
- "Never on a Friday." >> A rule for teams that cannot go back quickly. You can.
```
