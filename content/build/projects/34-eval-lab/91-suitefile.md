---
title: A test set that others can add to
stage: The working program
file: suitefile.py
gives: Cases live in a file, and a broken case is caught before it costs money
prod: The test set is the most valuable file in an AI team, more than the prompt. It lives in git, is reviewed like code, and grows with every bug a customer reports.
deep: evaluation | datasets
---
Test cases in Python code can only be changed by programmers. In a file with **one JSON object per line**, support staff and lawyers can add theirs too. Then mistakes come in: two cases with one name, a missing answer, a grader that does not exist.

Find **all** of them at once, before the first model call. Reporting one mistake per run makes people give up.

```build
=== task
`load_suite(text)` returns the cases. Each needs `id`, `input` and `expected`; `tags` defaults to `[]`, `grader` to `"contains"`. Collect every problem as `line N: ...`: broken JSON, missing fields, a repeated id, an unknown grader. If there is any, raise `ValueError` with all of them, one per line. An empty suite is an error too. `dump_suite(cases)` writes the text.
=== starter
import json
from graders import contains_answer, number_close

GRADERS = {"contains": contains_answer, "number": number_close}

def load_suite(text: str) -> list[dict]:
    cases, seen, wrong = [], set(), []
    for n, line in enumerate(text.splitlines(), 1):
        if not line.strip():
            continue
        try:
            case = {"tags": [], "grader": "contains", **json.loads(line)}
        except (ValueError, TypeError):
            raise ValueError(f"line {n}: not valid JSON")
            continue
        missing = [f for f in ("id", "input", "expected") if not case.get(f)]
        if missing:
            wrong.append(f"line {n}: missing {', '.join(missing)}")
        elif False:
            wrong.append(f"line {n}: the id {case['id']} is used twice")
        elif case["grader"] not in GRADERS:
            wrong.append(f"line {n}: no grader called {case['grader']}, there are {', '.join(GRADERS)}")
        else:
            seen.add(case["id"])
            cases.append(case)
    if False:
        wrong.append("The suite is empty")
    if wrong:
        raise ValueError("\n".join(wrong))
    return cases

def dump_suite(cases: list[dict]) -> str:
    return "".join(json.dumps(c, ensure_ascii=False) + "\n" for c in cases)
=== lines
raise ValueError(f"line {n}: not valid JSON") :: Stops at the first mistake. Collect them all.
elif False: :: Two cases with one id: in the comparison one silently replaces the other.
if False: :: An empty file passes with 0 mistakes of 0. That is the most dangerous green light there is.
=== check
Reads what it wrote :: load_suite(dump_suite(CASES)) == [{**c, "grader": "contains"} for c in CASES]
Fills in the defaults :: load_suite('{"id": "a", "input": "x", "expected": "y"}')[0]["tags"] == []
Reports all problems together :: _wrong('{no\n{"id": "a", "input": "x"}\n{"id": "a", "input": "x", "expected": "y", "grader": "vibes"}') == ["line 1", "line 2", "line 3"]
The same id twice :: "line 2" in _wrong('{"id": "a", "input": "x", "expected": "y"}\n{"id": "a", "input": "z", "expected": "y"}')
Empty is an error :: _wrong("\n") != []
Letters of every language stay readable :: "París" in dump_suite(CASES)
=== helpers
from questions import CASES
def _wrong(t):
    try: load_suite(t); return []
    except ValueError as e: return [l.split(":")[0] for l in str(e).split("\n")]
=== hint
Keep one list `wrong`. Raise only at the very end, with `"\n".join(wrong)`.
=== solution
import json
from graders import contains_answer, number_close

GRADERS = {"contains": contains_answer, "number": number_close}

def load_suite(text: str) -> list[dict]:
    cases, seen, wrong = [], set(), []
    for n, line in enumerate(text.splitlines(), 1):
        if not line.strip():
            continue
        try:
            case = {"tags": [], "grader": "contains", **json.loads(line)}
        except (ValueError, TypeError):
            wrong.append(f"line {n}: not valid JSON")
            continue
        missing = [f for f in ("id", "input", "expected") if not case.get(f)]
        if missing:
            wrong.append(f"line {n}: missing {', '.join(missing)}")
        elif case["id"] in seen:
            wrong.append(f"line {n}: the id {case['id']} is used twice")
        elif case["grader"] not in GRADERS:
            wrong.append(f"line {n}: no grader called {case['grader']}, there are {', '.join(GRADERS)}")
        else:
            seen.add(case["id"])
            cases.append(case)
    if not cases and not wrong:
        wrong.append("The suite is empty")
    if wrong:
        raise ValueError("\n".join(wrong))
    return cases

def dump_suite(cases: list[dict]) -> str:
    return "".join(json.dumps(c, ensure_ascii=False) + "\n" for c in cases)
```
