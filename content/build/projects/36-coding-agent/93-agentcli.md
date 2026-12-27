---
title: Let it loose on a folder
stage: The working program
file: cli.py
gives: A small Claude Code: task in, tested change out, and you decide
prod: Watch Claude Code or Cursor work and you'll see the same steps: read, edit, test, show the change, ask. They have a better model and more tools, but the loop is the one you wrote.
deep: coding-agents | agent-loop
---
All pieces in the order that protects you: load a copy, run the loop with guarded tools, run the tests **yourself**, show the diff, ask, write.

"The agent says the tests pass" is a claim by a model. Running them again costs a second and turns it into a fact.

```build
=== task
`fix(folder, task, model, ask)` returns `(code, text)`. Run the agent on a copy, with `edit_file` guarded by `ask(question)`. If it did not finish: code 1. Run the tests on the result: if they fail, code 1. Then show warnings and diff in the question to `ask`; on no, write nothing (code 1); on yes, save (code 0). `main` knows `demo FOLDER` and `fix FOLDER TASK`.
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
