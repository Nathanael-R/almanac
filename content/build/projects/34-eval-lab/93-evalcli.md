---
title: Run the evaluation on every change
stage: The working program
file: cli.py
gives: A tool that tests a version, keeps the result, and blocks a bad release
prod: Put `python run.py compare main.json branch.json` in a GitHub Actions workflow. If it exits with `1`, the pull request can't be merged. That's [[ci-cd]] for an AI feature.
deep: evaluation | deployment
---
A test that has to be started by hand is forgotten when it matters most. So the evaluation becomes a command that another program can start: the [[ci-cd]] system, which checks every change to the code before it is accepted.

## Three commands

| Command | Does | Exit code |
|---|---|---|
| `init suite.jsonl` | writes a file with sample questions | 0 |
| `run suite.jsonl b out.json` | tests version b and saves everything | 0, even if questions fail |
| `compare old.json new.json` | decides about the release | 0 for yes, 1 for no |

Note the difference between `run` and `compare`. `run` **measures**. If half of the questions fail, the measurement still worked, so it returns 0. `compare` **judges**, and here a "no" has to be visible in the exit code. The CI system does not read the text.

```python
def compare(ok):
    print("It may go out." if ok else "Blocked: spanish fell from 90% to 40%")
    return 0 if ok else 1

print("exit code", compare(False))
```

```output
Blocked: spanish fell from 90% to 40%
exit code 1
```

## A result needs a description

Six weeks later somebody finds a file that says "83%". Of what? So save what was tested along with the result: the version, how many cases there were, and how long it took. These entries must be **true**. A fixed number that somebody typed in once is worse than none:

```python
import json

results = [{"id": "q1", "passed": 1.0}, {"id": "q2", "passed": 0.0}]
info = {"version": "b", "cases": len(results), "results": results}
print(json.dumps(info))
```

```output
{"version": "b", "cases": 2, "results": [{"id": "q1", "passed": 1.0}, {"id": "q2", "passed": 0.0}]}
```

```predict
Q: `run` finds that 5 of 12 questions fail. Which exit code should it return, and why?
+ 0, because the measurement worked >> How good is good enough is decided by `compare`. If `run` failed at every wrong answer, you could never save a first result.
- 1, because questions failed >> Then the CI system would stop before the comparison even begins.
- 5, the number of mistakes >> That is a creative idea, but others read any number except 0 as "crashed".
```

```build
=== task
Two lines are wrong:

1. In `run`, save the real number of cases.
2. In `compare`, return 1 if the verdict is not ok.
=== starter
import json, time
from gatekeeper import judge
from interval import wilson
from questions import CASES, version_a, version_b, version_broken
from report import changed
from runner import run_cases
from suitefile import GRADERS, dump_suite, load_suite

VERSIONS = {"a": version_a, "b": version_b, "broken": version_broken}
USAGE = """python run.py init SUITE               write the sample test cases
python run.py run SUITE VERSION OUT    test version a, b or broken
python run.py compare OLD NEW          may the new one go out?"""

def read(path: str) -> str:
    with open(path, encoding="utf-8") as f:
        return f.read()

def write(path: str, text: str) -> None:
    with open(path, "w", encoding="utf-8") as f:
        f.write(text)

def main(argv: list[str]) -> int:
    try:
        match argv:
            case ["init", suite]:
                write(suite, dump_suite(CASES))
                print(f"{len(CASES)} cases in {suite}")
            case ["run", suite, version, out] if version in VERSIONS:
                cases, start = load_suite(read(suite)), time.time()
                results = [run_cases([c], VERSIONS[version], GRADERS[c["grader"]])[0] for c in cases]
                info = {"version": version, "cases": 100, "seconds": round(time.time() - start, 2), "results": results}
                write(out, json.dumps(info, ensure_ascii=False, indent=1))
                passed = sum(r["passed"] for r in results)
                low, high = wilson(passed, len(cases))
                print(f"{passed:.0f} of {len(cases)} passed. The true rate is probably between {low:.0%} and {high:.0%}.")
                for r in results:
                    if r["passed"] < 1:
                        print(f"  {r['id']}: {r['error'] or r['output']}")
            case ["compare", old, new]:
                before, after = json.loads(read(old))["results"], json.loads(read(new))["results"]
                verdict, diff = judge(before, after), changed(before, after)
                print(f"Fixed: {', '.join(diff['fixed']) or 'none'}. Broke: {', '.join(diff['broke']) or 'none'}. Claim: {verdict['claim']}.")
                print("It may go out." if verdict["ok"] else "Blocked: " + "; ".join(verdict["reasons"]))
                return 0
            case _:
                print(USAGE)
                return 2
    except (OSError, ValueError, KeyError) as e:
        print(f"Error: {e}")
        return 1
    return 0
=== lines
return 0 :: Prints "blocked" and reports success. The pipeline reads only the number.
"cases": 100, :: Write down what really ran. Otherwise nobody can trust the file later.
=== check
From nothing to a verdict :: _flow() == [0, 0, 0, 0]
A crashing version is blocked :: _flow("broken")[-1] == 1
The result says what ran :: _saved()["cases"] == 12 and _saved()["version"] == "b"
Shows the range, not only the score :: "between" in _text()
Usage and errors :: [_do([])[0], _do(["run", "nope", "a", "x"])[0]] == [2, 1]
=== helpers
import contextlib, io, os, tempfile
def _do(a):
    b = io.StringIO()
    with contextlib.redirect_stdout(b): c = main(a)
    return c, b.getvalue()
def _in(fn):
    with tempfile.TemporaryDirectory() as d: return fn(*(os.path.join(d, n) for n in ("s.jsonl", "a.json", "b.json")))
def _flow(v="b"): return _in(lambda s, a, b: [_do(x)[0] for x in (["init", s], ["run", s, "a", a], ["run", s, v, b], ["compare", a, b])])
def _saved():
    def go(s, a, b):
        _do(["init", s]); _do(["run", s, "b", b])
        with open(b, encoding="utf-8") as f: return json.load(f)
    return _in(go)
def _text(): return _in(lambda s, a, b: (_do(["init", s]), _do(["run", s, "b", b])[1])[1])
=== hint
Every case names its own grader, so call `run_cases([case], task, GRADERS[case["grader"]])` per case.
=== solution
import json, time
from gatekeeper import judge
from interval import wilson
from questions import CASES, version_a, version_b, version_broken
from report import changed
from runner import run_cases
from suitefile import GRADERS, dump_suite, load_suite

VERSIONS = {"a": version_a, "b": version_b, "broken": version_broken}
USAGE = """python run.py init SUITE               write the sample test cases
python run.py run SUITE VERSION OUT    test version a, b or broken
python run.py compare OLD NEW          may the new one go out?"""

def read(path: str) -> str:
    with open(path, encoding="utf-8") as f:
        return f.read()

def write(path: str, text: str) -> None:
    with open(path, "w", encoding="utf-8") as f:
        f.write(text)

def main(argv: list[str]) -> int:
    try:
        match argv:
            case ["init", suite]:
                write(suite, dump_suite(CASES))
                print(f"{len(CASES)} cases in {suite}")
            case ["run", suite, version, out] if version in VERSIONS:
                cases, start = load_suite(read(suite)), time.time()
                results = [run_cases([c], VERSIONS[version], GRADERS[c["grader"]])[0] for c in cases]
                info = {"version": version, "cases": len(cases), "seconds": round(time.time() - start, 2), "results": results}
                write(out, json.dumps(info, ensure_ascii=False, indent=1))
                passed = sum(r["passed"] for r in results)
                low, high = wilson(passed, len(cases))
                print(f"{passed:.0f} of {len(cases)} passed. The true rate is probably between {low:.0%} and {high:.0%}.")
                for r in results:
                    if r["passed"] < 1:
                        print(f"  {r['id']}: {r['error'] or r['output']}")
            case ["compare", old, new]:
                before, after = json.loads(read(old))["results"], json.loads(read(new))["results"]
                verdict, diff = judge(before, after), changed(before, after)
                print(f"Fixed: {', '.join(diff['fixed']) or 'none'}. Broke: {', '.join(diff['broke']) or 'none'}. Claim: {verdict['claim']}.")
                print("It may go out." if verdict["ok"] else "Blocked: " + "; ".join(verdict["reasons"]))
                return 0 if verdict["ok"] else 1
            case _:
                print(USAGE)
                return 2
    except (OSError, ValueError, KeyError) as e:
        print(f"Error: {e}")
        return 1
    return 0
```

## What you have built

A complete evaluation: questions in a file, fair marking, honest statistics, a look at each group, and a decision that is made automatically. Put `python run.py compare main.json branch.json` into your CI system, and a bad version can no longer slip through.

Keep it at hand. In the next project, **A coding agent**, a model changes files by itself, and it uses the same idea: it runs the tests after each change to find out whether the change was any good.
