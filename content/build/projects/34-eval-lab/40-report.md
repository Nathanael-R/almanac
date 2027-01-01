---
title: Slices: find where it fails
stage: The parts that do the work
file: report.py
gives: The weak spot that the average was hiding
prod: Look at each [[slice]] of the results: language, customer type, document type, length. A new model can score better overall and still be much worse for one group.
deep: evaluation#Slices | evaluation#What to tell your manager
---
Version B passes 83% of the questions. That can mean "a small mistake here and there". It can also mean "perfect in English, useless in Spanish". The average is the same, but in the second case the Spanish customers write to you on the day after the release.

## Look at groups

Every case has tags, such as `maths`, `facts` or `spanish`. Calculate the result for each tag separately. Such a group is called a [[slice]].

A case with two tags belongs to both groups. `setdefault` helps with collecting: it returns the list for a key, and creates it first if it is not there yet:

```python
groups = {}
for tags, passed in [(["facts"], 1), (["facts", "spanish"], 0), (["maths"], 1)]:
    for t in tags:
        groups.setdefault(t, []).append(passed)
print(groups)
```

```output
{'facts': [1, 0], 'spanish': [0], 'maths': [1]}
```

Always show how many cases a group has. 50% of two questions means that one was wrong, which is not a crisis.

## Compare case by case

The new version passes one question more than the old one. That sounds like a small step forward. It can also be four repaired and three broken ones:

```python
before = {"q1": 1, "q2": 1, "q3": 0, "q4": 0}
after = {"q1": 1, "q2": 0, "q3": 1, "q4": 1}
print(sum(before.values()), "->", sum(after.values()))
print("fixed:", [q for q in after if after[q] > before[q]])
print("broke:", [q for q in after if after[q] < before[q]])
```

```output
2 -> 3
fixed: ['q3', 'q4']
broke: ['q2']
```

Behind `q2` are people for whom it worked yesterday. They notice a step back far more than the others notice a step forward.

Compare by **id**, never by position in the list. As soon as somebody adds a question, the positions no longer fit.

```predict
Q: The average rises from 80% to 84%. Which finding would still make you stop the release?
- Two of the questions were repaired >> That is good news.
+ The group "spanish" fell from 90% to 40% >> The average hides it, because the group is small. For its users the product no longer works.
- One group has only three cases >> Then you should add cases, but this alone is no reason to stop.
```

```build
=== task
1. `by_tag(results)` returns for each tag `{"rate": share passed, "n": number of cases}`.
2. `changed(before, after)` compares two runs by `id`, and returns the lists `fixed` and `broke`. Ignore cases that did not exist before.
=== starter
def by_tag(results: list[dict]) -> dict[str, dict]:
    return {}

def changed(before: list[dict], after: list[dict]) -> dict[str, list[str]]:
    better = sum(r["passed"] for r in after) - sum(r["passed"] for r in before)
    return {"fixed": [], "broke": []}
=== lines
return {} :: A case with two tags counts in both. Always carry `n` along: 50% of 2 cases is not news.
better = sum( :: Plus 1 in total may be 4 fixed and 3 broken. The three broken ones are people for whom it worked yesterday. Compare **case by case**. Match by id, never by position, because the lists may differ.
=== check
Rates per tag :: by_tag([{"tags": ["x"], "passed": 1}, {"tags": ["x", "y"], "passed": 0}]) == {"x": {"rate": 0.5, "n": 2}, "y": {"rate": 0.0, "n": 1}}
Finds both kinds of change :: changed(_r(a=1, b=0, c=1), _r(a=0, b=1, c=1)) == {"fixed": ["b"], "broke": ["a"]}
Ignores new cases :: changed(_r(a=1), _r(a=1, z=0)) == {"fixed": [], "broke": []}
=== helpers
def _r(**k): return [{"id": i, "passed": p, "tags": []} for i, p in k.items()]
=== hint
`old = {r["id"]: r["passed"] for r in before}`, then go through `after` and compare where the id is in `old`.
=== solution
def by_tag(results: list[dict]) -> dict[str, dict]:
    groups = {}
    for r in results:
        for t in r["tags"]:
            groups.setdefault(t, []).append(r["passed"])
    return {t: {"rate": sum(g) / len(g), "n": len(g)} for t, g in groups.items()}

def changed(before: list[dict], after: list[dict]) -> dict[str, list[str]]:
    old = {r["id"]: r["passed"] for r in before}
    both = [r for r in after if r["id"] in old]
    return {"fixed": [r["id"] for r in both if r["passed"] > old[r["id"]]], "broke": [r["id"] for r in both if r["passed"] < old[r["id"]]]}
```

## What you have now

You see what the average hides: weak groups, and people for whom things got worse. Read the broken cases one by one. It takes ten minutes and usually shows the cause.

The tools are ready. From here on, it is about making others use them, starting with the questions themselves.

```play From A to B
===
from runner import run_cases
from graders import contains_answer
from report import changed
from questions import CASES, version_a, version_b
import view
a, b = (run_cases(CASES, v, contains_answer) for v in (version_a, version_b))
c = changed(a, b); text = {x["id"]: x["input"] for x in CASES}
view.figures([("A", f"{sum(r['passed'] for r in a):.0f} of 12"), ("B", f"{sum(r['passed'] for r in b):.0f} of 12"), ("Fixed", len(c["fixed"]), "good"), ("Broke", len(c["broke"]), "bad")])
view.chunks([{"text": text[i], "tag": "broke", "tone": "bad"} for i in c["broke"]] + [{"text": text[i], "tag": "fixed", "tone": "good"} for i in c["fixed"]])
```

```work Sade, product
"B scores 11 and A scores 8. Launch B today?"
- "Yes, 11 is more than 8." >> And Peru? It worked yesterday.
+ "Probably. It fixes four and breaks one, on twelve cases. Let me look at the broken one and add more facts first." >> You compared case by case, and you know twelve cases cannot carry much weight.
- "No, never change a running system." >> Then you keep four known mistakes to avoid looking at one.
```
