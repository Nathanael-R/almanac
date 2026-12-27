---
title: A report you could hand to your boss
stage: The working program
file: cli.py
gives: A question in, a report with sources and open points out
prod: When a real decision-maker opens an AI research report, they look for two signals immediately: can every factual claim be traced to a numbered source, and is the report upfront about conflicts and gaps? Put both front and center in the output.
deep: orchestration | ai-ux
---
All the background research in the world is wasted if the final report smooths over uncertainty and reads like a confident sales brochure. When one industry report estimates a market at 4 billion and another says 6 billion, picking one silently misleads the reader; an honest report surfaces both side by side under `## Sources disagree`.

This final command ties the whole crew together and formats a Markdown report you could hand straight to your boss: findings with citations, explicit disagreements, a `## Not found` section whenever a worker came back with gaps (instead of hiding silence), and a numbered source list. And if zero findings come back, returning exit code `1` ensures an empty report never slips past automation as a success.

```build
=== task
`conflicts(lines)` returns pairs of lines that both contain a number followed by `billion`, with different numbers. `to_markdown(goal, result)` has the title, the findings as a list, `## Sources disagree` and `## Not found` only when there is something, and a numbered `## Sources`. `main(argv, run_all)` takes the goal and an output file. Exit code 1 if no finding came back, 2 for usage.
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
