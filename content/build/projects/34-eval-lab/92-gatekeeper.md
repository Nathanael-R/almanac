---
title: May this version go out?
stage: The working program
file: gatekeeper.py
gives: A clear yes or no, with reasons, that nobody has to argue about
prod: This is an [[eval-gate]]. Agree on the rules while nothing is on fire. On release day everybody has a reason why this one time does not count.
deep: evaluation | agents-and-experiments | deployment
---
Two runs lie side by side. The new one passes 11 of 12, the old one 8 of 12. Ship it? Three questions come first:

1. Did it **finish**? A crash is not a wrong answer, it is a missing one.
2. Did a whole **group** get worse? A better average can hide that Spanish no longer works.
3. Is the difference larger than **chance**?

The first two can block. The third decides what you may claim.

```build
=== task
`judge(before, after)` returns `{"ok", "reasons", "claim"}`. Block when any case in `after` has an `error`; when a case is missing in `after`; or when a tag's rate falls by more than `drop` (0.2). `claim` is `"better"`, `"worse"` or `"no clear difference"`: compare the two `wilson` ranges, and speak of a difference only when they do not overlap.
=== starter
from interval import wilson
from report import by_tag

def judge(before: list[dict], after: list[dict], drop: float = 0.2) -> dict:
    reasons = []
    crashed = [r["id"] for r in after if r["error"]]
    if crashed:
        reasons.append(f"{len(crashed)} cases crashed, first {crashed[0]}")
    lost = set()
    if lost:
        reasons.append(f"cases missing: {', '.join(sorted(lost))}")
    old_tags, new_tags = by_tag(before), by_tag(after)
    for tag, was in old_tags.items():
        now = new_tags.get(tag)
        if now and was["rate"] - now["rate"] > drop:
            reasons.append(f"{tag} fell from {was['rate']:.0%} to {now['rate']:.0%}")
    low1, high1 = wilson(sum(r["passed"] for r in before), len(before))
    low2, high2 = wilson(sum(r["passed"] for r in after), len(after))
    claim = "no clear difference"
    if new > old:
        claim = "better"
    elif high2 < low1:
        claim = "worse"
    return {"ok": not reasons, "reasons": reasons, "claim": claim}
=== lines
lost = set() :: Somebody removes the hard cases, and the score goes up. Check that nothing is missing.
if new > old: :: 9 of 12 is not "better" than 8 of 12. That can happen with a coin.
=== check
A clear step forward :: judge(_r("0" * 40), _r("1" * 40)) == {"ok": True, "reasons": [], "claim": "better"}
A small step is not a claim :: judge(_r("1" * 8 + "0" * 4), _r("1" * 9 + "0" * 3))["claim"] == "no clear difference"
A crash blocks :: judge(_r("11"), [*_r("1"), {**_r("11")[1], "error": "TimeoutError"}])["ok"] is False
A missing case blocks :: judge(_r("1110"), _r("111"))["ok"] is False
A group that got worse blocks, although the total rose :: _group()["ok"] is False and "spanish" in _group()["reasons"][0]
The practice versions :: _real()["ok"] is True and judge(_run(version_a), _run(version_broken))["ok"] is False
=== helpers
from questions import CASES, version_a, version_b, version_broken
from runner import run_cases
from graders import contains_answer
def _r(marks, tag="all"): return [{"id": f"{tag}{i}", "tags": [tag], "output": "", "passed": int(m), "error": None} for i, m in enumerate(marks)]
def _group(): return judge(_r("0" * 20) + _r("1111", "spanish"), _r("1" * 20) + _r("1100", "spanish"))
def _run(v): return run_cases(CASES, v, contains_answer)
def _real(): return judge(_run(version_a), _run(version_b))
=== hint
`wilson(passed, n)` takes the number of passed cases: `sum(r["passed"] for r in results)`.
=== solution
from interval import wilson
from report import by_tag

def judge(before: list[dict], after: list[dict], drop: float = 0.2) -> dict:
    reasons = []
    crashed = [r["id"] for r in after if r["error"]]
    if crashed:
        reasons.append(f"{len(crashed)} cases crashed, first {crashed[0]}")
    lost = {r["id"] for r in before} - {r["id"] for r in after}
    if lost:
        reasons.append(f"cases missing: {', '.join(sorted(lost))}")
    old_tags, new_tags = by_tag(before), by_tag(after)
    for tag, was in old_tags.items():
        now = new_tags.get(tag)
        if now and was["rate"] - now["rate"] > drop:
            reasons.append(f"{tag} fell from {was['rate']:.0%} to {now['rate']:.0%}")
    low1, high1 = wilson(sum(r["passed"] for r in before), len(before))
    low2, high2 = wilson(sum(r["passed"] for r in after), len(after))
    claim = "no clear difference"
    if low2 > high1:
        claim = "better"
    elif high2 < low1:
        claim = "worse"
    return {"ok": not reasons, "reasons": reasons, "claim": claim}
```
