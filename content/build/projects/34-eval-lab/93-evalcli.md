---
title: Run it on every pull request
stage: The working program
file: cli.py
gives: A tool that tests a version, keeps the result, and blocks a bad release
prod: Drop `python run.py compare main.json branch.json` into a GitHub Actions workflow and an exit code of `1` turns the merge button red. That simple handshake is the entire engine behind [[ci-cd]] for AI features.
deep: evaluation | deployment
---
Running an eval once in a notebook is helpful; saving every run alongside its metadata (which version ran, how many cases were in the suite, and how long it took) turns it into engineering evidence you can actually trust a month later. Without that record, an old JSON file with *"83%"* inside tells nobody what was tested.

Here you wire the whole lab into three commands: `init` writes a starter suite, `run` executes a version and prints both its confidence interval and every individual failure, and `compare` hands two saved runs to your gatekeeper. Note the subtle exit-code difference: a finished `run` returns `0` even when cases fail (it only measured), whereas `compare` returns `1` the moment a regression blocks the release.

```build
=== task
`main` knows `init SUITE` (writes the sample cases), `run SUITE VERSION OUT` (runs, saves JSON, prints the rate with its range, then the failures) and `compare OLD NEW`. Return 0 when all is well, 1 when a release is blocked **or** something is wrong, 2 for usage. A finished `run` is 0 even with failures: it measures, it does not judge.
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
