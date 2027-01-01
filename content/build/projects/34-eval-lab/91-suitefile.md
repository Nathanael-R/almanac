---
title: A test suite in a file that others can edit
stage: The working program
file: suitefile.py
gives: Cases live in a file, and a broken case is caught before it costs money
prod: Look after your test set more carefully than your prompt. Keep it in git, review changes to it, and add a case each time a customer reports a bug.
deep: evaluation | datasets
---
The people who know the hardest questions are often not programmers. They work in support, in sales or in the legal department. If the test cases are in Python code, these people cannot add any. So move them to a file, with one JSON object on each line.

## When many people write, mistakes get in

A comma is missing. An answer was forgotten. Two cases have the same id. Somebody writes a grader that does not exist. All of this should be found **before** the first call to a model, because calls cost money.

And report **everything at once**. If the program names one mistake per run, somebody with nine of them has to start it ten times. So collect them in a list:

```python
import json

text = '{"id": "a", "expected": "42"}\n{no json\n{"id": "a"}'
wrong, seen = [], set()
for n, line in enumerate(text.splitlines(), 1):
    try:
        case = json.loads(line)
    except ValueError:
        wrong.append(f"line {n}: not valid JSON")
        continue
    if case["id"] in seen:
        wrong.append(f"line {n}: the id {case['id']} is used twice")
    seen.add(case["id"])
print("\n".join(wrong))
```

```output
line 2: not valid JSON
line 3: the id a is used twice
```

The line number is worth a lot to the person who has to find the mistake.

## Defaults

Not everybody wants to fill in every field. With `**` you can put a dictionary into another one. What comes later wins:

```python
defaults = {"tags": [], "grader": "contains"}
print({**defaults, "id": "a", "grader": "number"})
```

```output
{'tags': [], 'grader': 'number', 'id': 'a'}
```

## The most dangerous file is an empty one

If the file is empty by accident, no question fails. 0 mistakes, everything is green, and nothing was tested. So an empty suite is an error.

```predict
Q: Two cases have the same id. Why is that worth an error, if both are valid?
- Because JSON does not allow it >> JSON has no objection. The ids are on different lines.
+ Because later one silently replaces the other >> `changed` matches cases by id. One of the two would disappear from every comparison.
- Because it costs twice as much >> It costs exactly as much as two cases with different ids.
```

```build
=== task
In `load_suite`, three lines are wrong:

1. If a line is not valid JSON, add it to `wrong` instead of stopping there.
2. Report an id that is in `seen` already.
3. Report an empty suite: no cases, and nothing in `wrong` either.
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

## What you have now

A test suite that the whole company can work on, with error messages that people understand. Keep the file in Git, and add a case whenever a customer reports a mistake. In this way the suite becomes more valuable every month.

Now the results of two versions lie in front of you. Who decides?
