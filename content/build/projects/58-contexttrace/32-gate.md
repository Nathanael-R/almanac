---
title: A release gate: stop bad changes before they ship
stage: Ship it and keep it healthy
file: gate.py
node: release
gives: A change that makes answers worse cannot be merged
prod: Teams make this a required check on the pull request, like unit tests. You can't merge a prompt change until the eval has run.
deep: deployment#Evaluation in CI | deployment#A build that tests AI | evaluation#Record enough to repeat it | coding-agents#Reading a diff in the right order
---
You change one word in the prompt. All the tests of your code are green, because the code is fine. But the answers are worse, and nobody notices until customers complain. With AI systems, a prompt, the name of a model or the size of a chunk is as much a change as a line of code.

You already have the numbers from stage 6. Now they become a barrier. After each change, the tests run automatically, and if the numbers are bad, the change cannot be released. This is an [[eval-gate]].

## Two kinds of limits

- **Absolute**: the share of supported answers must never be below 0.90.
- **Relative**: it must not be more than 0.02 worse than the version that is live **now**. A little up and down is normal, so a small drop is allowed. A gate that sounds the alarm for nothing is soon ignored.

## Higher or lower?

For most numbers, more is better. For the waiting time and for data leaks, less is better. With a small trick you need only one comparison: multiply by -1, and "less is better" turns into "more is better":

```python
for name, better, new, limit in [("faithful", "up", 0.85, 0.90), ("p95", "down", 7.0, 6.0), ("p95", "down", 3.0, 6.0)]:
    sign = 1 if better == "up" else -1
    print(name, new, "| fails:", sign * new < sign * limit)
```

```output
faithful 0.85 | fails: True
p95 7.0 | fails: True
p95 3.0 | fails: False
```

## Decimals are not exact

```python
print(0.95 - 0.93 > 0.02, 0.95 - 0.93)
print(0.95 - 0.93 > 0.02 + 1e-9)
```

```output
False 0.019999999999999907
False
```

Computers store such numbers with tiny errors. A small extra amount, `1e-9`, prevents a change from failing because of the 17th decimal.

```predict
Q: The new run contains no number for data leaks at all, because the measurement failed. What should the gate do?
- Let it pass, since no leak was found >> "Not found" and "not looked for" are two different things.
+ Stop the change, and say that this was not measured >> An alarm system without power is not a sign that everything is fine.
- Use the number of the last version >> It says nothing about this one.
```

```build
=== task
`check_release(live, new, rules)` returns `(ok, reasons)`. For each rule:

1. If the number is missing in `new`, add a reason that contains the name.
2. Compare it with `limit`, with the right direction.
3. If this is fine and the number is in `live`, compare the two versions. A drop of more than `drop` (plus `1e-9`) is a reason too.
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

## What you have now

A gate for quality, like the one you know for code. In the experiment there are four small changes. Decide for yourself before you look at the verdict.

Write down the limits **before** you see the results. Whoever sets the limit afterwards always finds a reason to let their own work pass.

But no test contains everything that real people ask.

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

```work Tomi, mobile
"It's just a wording change in the prompt. Can we skip the [[eval-gate|evals]]?"
- "Sure, it's only text." >> The prompt is the program. That one word decides how every answer comes out.
+ "They take four minutes. Last time a wording change cost us six points." >> A fast check and a real story. That is how a rule survives.
- "No, rules are rules." >> True, and it persuades nobody. Say what the rule protects.
```
