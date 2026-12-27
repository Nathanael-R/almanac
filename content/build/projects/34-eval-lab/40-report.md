---
title: Find where it fails
stage: The parts that do the work
file: report.py
gives: The weak spot that the average was hiding
prod: Always inspect [[slice|slices]] by language, customer tier, document type, and input length: a model upgrade that lifts the overall average very often hides a sharp regression inside one key segment.
deep: evaluation#Slices | evaluation#What to tell your manager
---
An overall pass rate of 83% sounds reassuringly uniform, yet a single average can hide a disaster in plain sight. It might mean steady 83% quality across the board, or it might mean 100% in English and 20% in Spanish, which is the exact kind of silent failure that fills your support inbox the morning after a launch.

Two breakdowns expose what the headline hides. First, group scores by tag (keeping the sample count `n` next to every rate so 50% on two cases never looks like a crisis). Second, when comparing two runs, match every single case by ID to list exactly what got **fixed** and what **broke**, because a net gain of +1 might really be four wins paid for by three angry regressions.

```build
=== task
`by_tag` gives pass rate and number of cases for each tag. `changed` compares two runs by id and returns which cases were `fixed` and which `broke`.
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
