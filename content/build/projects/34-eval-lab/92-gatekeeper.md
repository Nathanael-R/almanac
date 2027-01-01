---
title: Release rules: may this version go out?
stage: The working program
file: gatekeeper.py
gives: A clear yes or no, with reasons, that nobody has to argue about
prod: This is an [[eval-gate]]. Agree on the rules before release day. Once everyone is in a hurry, there's always a reason to make an exception.
deep: evaluation | agents-and-experiments | deployment
---
It is Friday, and the new version is ready. One group got a little worse, but the customer is waiting. In this situation there is always a reason to make an exception. So write the rules down **before**, as code. Such an automatic decision is called an [[eval-gate]].

## Three rules that can block

1. **Something crashed.** A crash means that you do not have a result for this case.
2. **Cases are missing.** If somebody removes the hard questions, the result gets better. So everything that was in the old run must be in the new one too.
3. **A group got clearly worse**, whatever the average says.

Missing cases are easy to find with sets:

```python
before = [{"id": "q1"}, {"id": "q2"}, {"id": "q3"}]
after = [{"id": "q1"}, {"id": "q3"}]
print({r["id"] for r in before} - {r["id"] for r in after})
```

```output
{'q2'}
```

## What you may claim

"It may go out" and "it is better" are two different statements. For the second, use the ranges from lesson 3. Only if they do **not overlap** may you speak of a difference:

```python
from interval import wilson

for old, new, n in [(8, 9, 12), (20, 36, 40)]:
    low1, high1 = wilson(old, n)
    low2, high2 = wilson(new, n)
    print(f"{old}/{n}: {low1:.2f} to {high1:.2f}   {new}/{n}: {low2:.2f} to {high2:.2f}   better: {low2 > high1}")
```

```output
8/12: 0.39 to 0.86   9/12: 0.47 to 0.91   better: False
20/40: 0.35 to 0.65   36/40: 0.77 to 0.96   better: True
```

In the first line, the ranges overlap widely. In the second, even the lowest value of the new version is above the highest of the old one.

This rule is careful. Real but small improvements are sometimes not recognised. That is the better kind of mistake here.

```predict
Q: The new version passes all rules, and the claim is "no clear difference". May it go out?
- No, only improvements may be released >> Then you could never release a cheaper or faster version of equal quality.
+ Yes, but nobody should announce that it is better >> Nothing speaks against it. There is only no proof of an improvement.
- Yes, and the claim can be ignored >> It matters as soon as somebody writes about it to a customer.
```

```build
=== task
Most of `judge` is finished. Two lines are wrong:

1. `lost` should contain the ids that are in `before` but not in `after`.
2. Say `"better"` only if the lower end of the new range is above the upper end of the old one.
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

## What you have now

A decision with reasons, the same on a quiet Monday as on a hectic Friday. The rules can be changed, of course, but in an open discussion, and not in the hour before a release.

It only helps if it runs every time, and that is the last lesson.
