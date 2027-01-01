---
title: A report that shows its doubts
stage: The working program
file: cli.py
gives: A question in, a report with sources and open points out
prod: People who have to make a decision from your report look for two things: where each claim came from, and what you couldn't find out. Make both easy to see.
deep: orchestration | ai-ux
---
The best research is worthless if the report hides what is uncertain. One source says 4 billion, another says 6. If you choose one of them silently, the reader makes a decision based on something you knew to be doubtful.

A good report has four parts:

1. **Findings**, each with its sources.
2. **Sources disagree**: where two contradict each other.
3. **Not found**: what remained open.
4. **Sources**, numbered.

The second and third appear only if there is something in them.

## Find contradictions

Compare every number with every other. `combinations` gives you all pairs, each only once:

```python
import itertools, re

lines = ["It is 4 billion [1]", "It is 6 billion [2]", "Three firms [3]"]
numbers = [(float(m.group(1)), line) for line in lines if (m := re.search(r"([\d.]+) billion", line))]
print(numbers)
print([(a, b) for (x, a), (y, b) in itertools.combinations(numbers, 2) if x != y])
```

```output
[(4.0, 'It is 4 billion [1]'), (6.0, 'It is 6 billion [2]')]
[('It is 4 billion [1]', 'It is 6 billion [2]')]
```

`:=` stores the result of the search and checks it at the same time. Lines without a number in billions are left out.

This is a very simple method. It finds only numbers in billions, and it does not know whether both are about the same thing. In production, a model would do this. But even the simple version is better than silence.

## Build a list for the report

With `*`, you spread one list inside another:

```python
gaps = ["rules: Timeout"]
out = ["# The lamp market", ""]
if gaps:
    out += ["## Not found", "", *(f"- {g}" for g in gaps)]
print("\n".join(out))
```

```output
# The lamp market

## Not found

- rules: Timeout
```

```predict
Q: The research has found nothing at all. The report consists of a title and an empty list of sources. Which exit code should the program return?
- 0, because it did not crash >> The next program in line then sends an empty report to the board.
+ 1, because the task has not been fulfilled >> For other programs, "ran through" and "successful" are the same thing, unless you tell them otherwise.
- 2, because the question was wrong >> 2 stands for a wrong call. The question may well have been good.
```

```build
=== task
1. `to_markdown` hides the gaps. Show the section `## Not found` if there are any.
2. `main` always returns 0. Return 1 if there were no findings.
=== starter
import itertools, os, re
from crew import run_team
from fieldwork import investigate
from library import PLAN
from web import open_page, search

USAGE = 'python run.py "QUESTION" report.md     research it and write a report'
DISTRUST = {"blog.example"}

def conflicts(lines: list[str]) -> list[tuple[str, str]]:
    numbers = [(m.group(1), line) for line in lines if (m := re.search(r"([\d.]+) billion", line))]
    return [(a, b) for (x, a), (y, b) in itertools.combinations(numbers, 2) if float(x) != float(y)]

def to_markdown(goal: str, result: dict) -> str:
    out = [f"# {goal}", "", *(f"- {line}" for line in result["lines"])]
    clash = conflicts(result["lines"])
    if clash:
        out += ["", "## Sources disagree", "", *(f"- {a} But: {b}" for a, b in clash)]
    if False:
        out += ["", "## Not found", "", *(f"- {g}" for g in result["gaps"])]
    out += ["", "## Sources", "", *(f"{i}. {u}" for i, u in enumerate(result["sources"], 1))]
    return "\n".join(out) + "\n"

def main(argv: list[str], run_all=map) -> int:
    if len(argv) != 2:
        print(USAGE)
        return 2
    goal, path = argv
    result = run_team(goal, PLAN, lambda task, brief: investigate(task, search, open_page, 5, DISTRUST), run_all)
    with open(path, "w", encoding="utf-8") as f:
        f.write(to_markdown(goal, result))
    print(f"{len(result['lines'])} findings from {len(result['sources'])} pages, {len(result['gaps'])} gaps. Saved in {os.path.basename(path)}.")
    return 0
=== lines
if False: :: Hides what is missing. The reader takes silence for "nothing important".
return 0 :: An empty report counts as a success.
=== check
Finds the disagreement :: len(conflicts(["It is 4 billion [1]", "It is 6 billion [2]", "Rules [3]"])) == 1
Same number, no conflict :: conflicts(["4 billion [1]", "about 4 billion [2]"]) == []
Sources are numbered :: "1. https://a.org" in _md([])
Gaps are shown :: "## Not found" in _md(["rules: Timeout"]) and "## Not found" not in _md([])
Writes a file :: _main()[0] == 0 and "# The lamp market" in _main()[1] and "## Sources disagree" in _main()[1]
Usage :: main([]) == 2
=== helpers
import tempfile
def _md(gaps): return to_markdown("T", {"lines": ["A [1]"], "sources": ["https://a.org"], "gaps": gaps})
def _main():
    p = os.path.join(tempfile.mkdtemp(), "r.md"); c = main(["The lamp market", p])
    with open(p, encoding="utf-8") as f: return c, f.read()
=== hint
`re.search(r"([\d.]+) billion", line)` gives the number, if there is one.
=== solution
import itertools, os, re
from crew import run_team
from fieldwork import investigate
from library import PLAN
from web import open_page, search

USAGE = 'python run.py "QUESTION" report.md     research it and write a report'
DISTRUST = {"blog.example"}

def conflicts(lines: list[str]) -> list[tuple[str, str]]:
    numbers = [(m.group(1), line) for line in lines if (m := re.search(r"([\d.]+) billion", line))]
    return [(a, b) for (x, a), (y, b) in itertools.combinations(numbers, 2) if float(x) != float(y)]

def to_markdown(goal: str, result: dict) -> str:
    out = [f"# {goal}", "", *(f"- {line}" for line in result["lines"])]
    clash = conflicts(result["lines"])
    if clash:
        out += ["", "## Sources disagree", "", *(f"- {a} But: {b}" for a, b in clash)]
    if result["gaps"]:
        out += ["", "## Not found", "", *(f"- {g}" for g in result["gaps"])]
    out += ["", "## Sources", "", *(f"{i}. {u}" for i, u in enumerate(result["sources"], 1))]
    return "\n".join(out) + "\n"

def main(argv: list[str], run_all=map) -> int:
    if len(argv) != 2:
        print(USAGE)
        return 2
    goal, path = argv
    result = run_team(goal, PLAN, lambda task, brief: investigate(task, search, open_page, 5, DISTRUST), run_all)
    with open(path, "w", encoding="utf-8") as f:
        f.write(to_markdown(goal, result))
    print(f"{len(result['lines'])} findings from {len(result['sources'])} pages, {len(result['gaps'])} gaps. Saved in {os.path.basename(path)}.")
    return 0 if result["lines"] else 1
```

## What you have built

A research team: it plans, divides the work, reads at the same time, checks its sources, and shows its doubts. Download the project, ask a question, and look at the report. There you will find the 4 and the 6 billion side by side.

If you ever need to decide whether a task needs several agents, remember the experiment from lesson 2. Often one is enough.

These workers read finished pages. In the next project, **An agent that uses a website**, you let one go where people click: buttons, forms, and pop-ups that get in the way.
