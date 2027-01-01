---
title: The complete coding agent
stage: The working program
file: cli.py
gives: A small Claude Code: task in, tested change out, and you decide
prod: Watch Claude Code or Cursor work and you'll see the same steps: read, edit, test, show the change, ask. They have a better model and more tools, but the loop is the one you wrote.
deep: coding-agents | agent-loop
---
You have tools, a loop, permissions, compaction, a copy of the folder and a diff. The function `fix` connects them, and here the order is everything.

| Step | Why at this point |
|---|---|
| 1. Load the folder and make a copy | the agent never works on the original |
| 2. Run the loop with guarded tools | you are asked before each change |
| 3. Not finished within the limit? Stop | half a solution is none |
| 4. Run the tests **yourself** | the agent's word is not a proof |
| 5. Show warnings and the diff, and ask | you decide with your own eyes |
| 6. Save | only now does the folder change |

## "All tests pass" is a claim

When a model says that the tests pass, it has written a probable sentence. Perhaps it ran them before its last change. Perhaps never. Running them again takes a second, and makes a fact of the claim:

```python
from workspace import FILES, run_tests

agent_says = "All done, tests pass!"
print(agent_says, "| really:", run_tests(FILES))
```

```output
All done, tests pass! | really: FAILED test_percent: expected 135, got 140
```

## A copy, not a second name

`files = before` does **not** create a copy. It gives the same dictionary a second name:

```python
before = {"a.py": "old"}
files = before
files["a.py"] = "new"
print(before["a.py"], before == files)

before = {"a.py": "old"}
files = dict(before)
files["a.py"] = "new"
print(before["a.py"], before == files)
```

```output
new True
old False
```

With the first version, the agent changes the "before" as well. The comparison at the end finds no difference, and reports that nothing has changed.

```predict
Q: The agent's work is finished and the tests pass, but you answer "no" to the last question. What is in your folder?
+ Exactly what was there before >> The agent worked only on the copy. As long as nobody says yes, nothing is written.
- The agent's changes, you have to undo them >> It would be so if the tools wrote to the disk directly.
- The tests of the agent, but not the code >> Nothing at all is written.
```

```build
=== task
Two lines in `fix` are wrong:

1. `files` should be a **copy** of `before`.
2. `result` should come from running the tests on `files`, not from trusting the agent.
=== starter
from diffview import show_diff, warnings
from diskproject import load_project, save_changes
from loop import run_agent
from permissions import guard
from compacting import compact
from tools import make_tools
from workspace import FILES, run_tests, scripted_model

USAGE = """python run.py demo FOLDER        make a small project with a bug
python run.py fix FOLDER TASK    let the agent work on it"""

def fix(folder: str, task: str, model, ask) -> tuple[int, str]:
    before = load_project(folder)
    files = before
    tools = make_tools(files, lambda: run_tests(files))
    guarded = guard(tools, {"edit_file"}, lambda name, args: ask(f"May I use {name} on {args.get('path')}?"))
    done = run_agent(task, guarded, lambda messages: model(compact(messages)))
    if not done["done"]:
        return 1, f"It gave up after {done['steps']} steps. Nothing was written."
    result = "1 passed"
    if "FAILED" in result:
        return 1, f"It says it is done, but: {result}. Nothing was written."
    diff = show_diff(before, files)
    if not diff:
        return 1, "It changed nothing."
    notes = "".join(f"Careful! {w}\n" for w in warnings(before, files))
    if not ask(f"{notes}{diff}\n{result}. Write this to your folder?"):
        return 1, "Nothing was written."
    return 0, f"Changed {', '.join(save_changes(folder, before, files))} in {done['steps']} steps."

def main(argv: list[str]) -> int:
    match argv:
        case ["demo", folder]:
            save_changes(folder, {}, FILES)
            print(f"A project with a bug is in {folder}. Now: python run.py fix {folder} \"Fix the failing test\"")
            return 0
        case ["fix", folder, task]:
            code, text = fix(folder, task, scripted_model, lambda q: input(f"{q} [y/n] ").strip().lower() == "y")
            print(text)
            return code
    print(USAGE)
    return 2
=== lines
files = before :: The tools now change the "before" too, so there is never a difference to show.
result = "1 passed" :: Believes the agent. Run the tests yourself.
=== check
Fixes the sample project :: _go(lambda q: True) == (0, True)
On "no" the folder stays as it was :: _go(lambda q: "Write" not in q) == (1, False)
Denied edits lead nowhere, safely :: _go(lambda q: False) == (1, False)
The person sees the diff :: any("+    return sum(prices) * (100 - discount) / 100" in q for q in _asked())
A liar is caught :: _go(lambda q: True, lambda ms: {"text": "All done, tests pass!"}) == (1, False)
Usage :: main([]) == 2
=== helpers
import tempfile
def _go(ask, model=scripted_model):
    with tempfile.TemporaryDirectory() as d:
        save_changes(d, {}, FILES); code, _ = fix(d, "Fix the failing test", model, ask); return code, load_project(d) != FILES
def _asked(): qs = []; _go(lambda q: qs.append(q) or True); return qs
=== hint
`guard(tools, {"edit_file"}, approve)` calls `approve(name, args)`. Turn that into one readable question for `ask`.
=== solution
from diffview import show_diff, warnings
from diskproject import load_project, save_changes
from loop import run_agent
from permissions import guard
from compacting import compact
from tools import make_tools
from workspace import FILES, run_tests, scripted_model

USAGE = """python run.py demo FOLDER        make a small project with a bug
python run.py fix FOLDER TASK    let the agent work on it"""

def fix(folder: str, task: str, model, ask) -> tuple[int, str]:
    before = load_project(folder)
    files = dict(before)
    tools = make_tools(files, lambda: run_tests(files))
    guarded = guard(tools, {"edit_file"}, lambda name, args: ask(f"May I use {name} on {args.get('path')}?"))
    done = run_agent(task, guarded, lambda messages: model(compact(messages)))
    if not done["done"]:
        return 1, f"It gave up after {done['steps']} steps. Nothing was written."
    result = run_tests(files)
    if "FAILED" in result:
        return 1, f"It says it is done, but: {result}. Nothing was written."
    diff = show_diff(before, files)
    if not diff:
        return 1, "It changed nothing."
    notes = "".join(f"Careful! {w}\n" for w in warnings(before, files))
    if not ask(f"{notes}{diff}\n{result}. Write this to your folder?"):
        return 1, "Nothing was written."
    return 0, f"Changed {', '.join(save_changes(folder, before, files))} in {done['steps']} steps."

def main(argv: list[str]) -> int:
    match argv:
        case ["demo", folder]:
            save_changes(folder, {}, FILES)
            print(f"A project with a bug is in {folder}. Now: python run.py fix {folder} \"Fix the failing test\"")
            return 0
        case ["fix", folder, task]:
            code, text = fix(folder, task, scripted_model, lambda q: input(f"{q} [y/n] ").strip().lower() == "y")
            print(text)
            return code
    print(USAGE)
    return 2
```

## What you have built

A small coding agent that finds a bug, repairs it, checks its own work, and asks before it writes. When you watch Claude Code or Cursor now, you will recognise each step. They have a better model and more tools, but the loop is yours.

Your tools live inside your program. If somebody wants to use them from another assistant, they have to write them again. The next project, **An MCP server**, solves exactly this.
