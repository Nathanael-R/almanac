---
title: Stop a bad change before it ships
stage: Ship it and keep it healthy
file: gate.py
node: release
gives: A change that makes answers worse cannot be merged
prod: Teams make this a required check on the pull request, like unit tests. You can't merge a prompt change until the eval has run.
deep: deployment#Evaluation in CI | deployment#A build that tests AI | evaluation#Record enough to repeat it | coding-agents#Reading a diff in the right order
---
You change a single word in the prompt. All unit tests are green, because the code is fine. The answers are worse. For AI systems a prompt, a model name or a chunk size is as much a release as code is. So your evaluation has to run on every change, in [[ci-cd|CI]].

```play Your pull request
look :: Would you have merged it? Decide before you read the verdict.
pick case = fine:A small clean-up, slow:A second model call, prompt:A friendlier prompt, filter:A faster search query :: Your pull request
===
faith, hits, leaks, p95 = {"fine": (.95, .91, 0, 2.9), "slow": (.97, .92, 0, 6.5), "prompt": (.86, .90, 0, 3.0), "filter": (.95, .93, 1, 1.8)}[case]
from gate import check_release
import view
base = {"faithful": .95, "hit_rate": .90, "leaks": 0, "p95": 3.0}
ok, why = check_release(base, {"faithful": faith, "hit_rate": hits, "leaks": leaks, "p95": p95})
view.table(["", "Now live", "Your change"], [["Backed by sources", base["faithful"], f"{faith:.2f}"], ["Hit rate", base["hit_rate"], f"{hits:.2f}"], ["Tenant leaks", 0, leaks], ["p95", "3.0 s", f"{p95} s"]])
view.message("CI", "All checks passed. You can merge." if ok else "Blocked: " + "; ".join(why), "good" if ok else "bad")
```

```build
=== task
Fill in the rules. `limit` is absolute: worse than this fails, always. `drop` is relative: worse than the live version by more than this fails. For `"up"`, higher is better, for `"down"`, lower is. A metric **missing** from the new run fails too. Return `(ok, reasons)`.
=== starter
RULES = {
    "faithful": {"better": "up", "limit": 0.90, "drop": 0.02},
    "hit_rate": {"better": "up", "limit": 0.80, "drop": 0.05},
    "leaks": {"better": "down", "limit": 0, "drop": 0},
    "p95": {"better": "down", "limit": 6.0, "drop": 1.0},
}

def check_release(live: dict, new: dict, rules: dict = RULES) -> tuple[bool, list[str]]:
    reasons = []
    for name, rule in rules.items():
        if new[name] < rule["limit"]:
            reasons.append(f"{name} is {new[name]}")
    return not reasons, reasons
=== lines
RULES = { :: Agree on this *before* the results are in. Choosing the bar after you see the score is how teams talk themselves into bad releases.
"leaks": :: Some things are never traded. Ten points more accuracy do not buy one leaked document. These are **hard constraints**. The rest can be weighed.
new[name] < rule["limit"] :: Wrong for p95 and leaks, where *low* is good. A flipped sign in a check is a nasty bug: it lets the worst version through and blocks the best.
return not reasons, reasons :: Results wobble by a point or two from run to run. If the gate blocks for noise, people learn to press "run again" until it is green, and then you have no gate. That is what the allowed `drop` is for.
=== check
An equal version passes :: check_release(_live, _live) == (True, [])
Below the limit fails :: check_release(_live, {**_live, "faithful": 0.89})[0] is False
A large drop fails, even above the limit :: check_release({**_live, "hit_rate": 0.95}, {**_live, "hit_rate": 0.85})[0] is False :: Compare with `live[name]` as well.
One leak fails :: check_release(_live, {**_live, "leaks": 1})[0] is False :: For "down", bad is `value > limit`.
Slower by two seconds fails :: check_release(_live, {**_live, "p95": 5.1})[0] is False
A small wobble passes :: check_release(_live, {**_live, "faithful": 0.94, "p95": 3.4})[0] is True
A missing metric fails, and is named :: "leaks" in " ".join(check_release(_live, {k: v for k, v in _live.items() if k != "leaks"})[1])
=== helpers
_live = {"faithful": 0.95, "hit_rate": 0.90, "leaks": 0, "p95": 3.0}
=== hint
A trick: `sign = 1 if rule["better"] == "up" else -1`. Then `sign * new < sign * limit` works for both. And `sign * (live - new) > drop + 1e-9`.
=== solution
RULES = {
    "faithful": {"better": "up", "limit": 0.90, "drop": 0.02},
    "hit_rate": {"better": "up", "limit": 0.80, "drop": 0.05},
    "leaks": {"better": "down", "limit": 0, "drop": 0},
    "p95": {"better": "down", "limit": 6.0, "drop": 1.0},
}

def check_release(live: dict, new: dict, rules: dict = RULES) -> tuple[bool, list[str]]:
    reasons = []
    for name, rule in rules.items():
        if name not in new:
            reasons.append(f"{name} was not measured")
            continue
        sign = 1 if rule["better"] == "up" else -1
        if sign * new[name] < sign * rule["limit"]:
            reasons.append(f"{name} is {new[name]}, the limit is {rule['limit']}")
        elif name in live and sign * (live[name] - new[name]) > rule["drop"] + 1e-9:
            reasons.append(f"{name} went from {live[name]} to {new[name]}")
    return not reasons, reasons
```

```work Tomi, mobile
"It's just a wording change in the prompt. Can we skip the [[eval-gate|evals]]?"
- "Sure, it's only text." >> The prompt is the program. That one word decides how every answer comes out.
+ "They take four minutes. Last time a wording change cost us six points." >> A fast check and a real story. That is how a rule survives.
- "No, rules are rules." >> True, and it persuades nobody. Say what the rule protects.
```
