---
title: Shadow mode: test on real traffic without risk
stage: The parts that do the work
file: shadow.py
gives: A check on real requests that hurts nobody
prod: Before you switch to a cheaper model, send it a copy of 5% to 10% of your real traffic and don't show anyone the answers. Compare how often it disagrees, how slow it is and what you'd save. Then you find the problems before your customers do.
deep: deployment#Canary, with numbers | agents-and-experiments#Offline and online | observability#Alerts worth waking up for
---
There is a new model that costs a third. On your test questions it is just as good. Do you switch? Your test questions are three months old. People ask something different by now.

You could give the new model to 10% of the users. But if it is bad, they are the ones to suffer. There is a gentler way: **shadow mode**. The old model answers, as always. In the background, the new one gets a copy of the same question. Nobody sees its answer. You only compare.

## What do you compare?

For each request, there is a pair:

```python
from shadow import shadow_verdict

fine = {"agreed": True, "prod_ms": 400, "cand_ms": 420, "prod_cost": 0.02, "cand_cost": 0.006}
slow = {**fine, "cand_ms": 1900}
print(shadow_verdict([fine] * 20))
print(shadow_verdict([fine] * 18 + [slow] * 2))
```

```output
{'promote': True, 'disagree_rate': 0.0, 'latency_ratio': 1.05, 'cost_savings': 0.7, 'reasons': []}
{'promote': False, 'disagree_rate': 0.0, 'latency_ratio': 4.75, 'cost_savings': 0.7, 'reasons': ['too_slow']}
```

- **disagree_rate**: how often do the two say something different? Another model or simple rules decide this.
- **latency_ratio**: how much slower is it? With the p95, of course.
- **cost_savings**: what do you save?

In the second case, everything agrees and 70% is saved. And yet it is stopped, because every tenth person would wait almost five times as long.

```predict
Q: The new model agrees in 97% of cases, saves 65%, and is twice as slow at the p95. The boss is delighted about the 65%. What does your check say?
- Switch, since two out of three are excellent >> The third one is felt by the users every day.
+ Do not switch, and give the reason "too slow" >> Good numbers must not make up for a bad one. Perhaps you can use the model where nobody is waiting, such as at night.
- Switch, since the average is probably fine >> You know what to think of averages.
```

## The reason is worth more than the verdict

So collect reasons in a list. If it is empty, the way is free:

```python
for disagree, ratio in [(0.02, 1.1), (0.10, 2.0)]:
    reasons = []
    if disagree > 0.05:
        reasons.append("disagreement_too_high")
    if ratio > 1.25:
        reasons.append("too_slow")
    print(not reasons, reasons)
```

```output
True []
False ['disagreement_too_high', 'too_slow']
```

```build
=== task
`shadow_verdict` looks only at how often the two agree. Complete it:

1. `latency_ratio`: the p95 of `cand_ms` divided by the p95 of `prod_ms`. Use your `percentile`.
2. `cost_savings`: 1 minus the sum of all `cand_cost` divided by the sum of all `prod_cost`.
3. `reasons`: `"disagreement_too_high"` and `"too_slow"`, if the limits are exceeded. `promote` is true if there are none.

Round the three numbers to 4 places.
=== starter
from tail import percentile

def shadow_verdict(pairs: list[dict], max_disagree: float = 0.05, max_latency_ratio: float = 1.25) -> dict:
    if not pairs:
        return {"promote": False, "disagree_rate": 0.0, "latency_ratio": 0.0, "cost_savings": 0.0, "reasons": ["empty"]}
    disagree = sum(not p["agreed"] for p in pairs) / len(pairs)
    return {"promote": disagree <= max_disagree, "disagree_rate": round(disagree, 4), "latency_ratio": 1.0, "cost_savings": 0.0, "reasons": []}
=== lines
return {"promote": disagree <= max_disagree :: This ignores tail latency and cost savings, and leaves `reasons` empty. Compute `p95_prod = percentile([p["prod_ms"] for p in pairs], 95)` and `p95_cand = percentile([p["cand_ms"] for p in pairs], 95)` so slow tails block promotion even when agreement looks great.
=== check
Promotes cheaper fast agreeing candidate :: shadow_verdict([{"agreed": True, "prod_ms": 400, "cand_ms": 420, "prod_cost": 0.02, "cand_cost": 0.006}] * 20) == {"promote": True, "disagree_rate": 0.0, "latency_ratio": 1.05, "cost_savings": 0.7, "reasons": []}
Blocks high disagreement :: shadow_verdict([{"agreed": False, "prod_ms": 400, "cand_ms": 380, "prod_cost": 0.02, "cand_cost": 0.01}] * 2 + [{"agreed": True, "prod_ms": 400, "cand_ms": 380, "prod_cost": 0.02, "cand_cost": 0.01}] * 18)["reasons"] == ["disagreement_too_high"]
Blocks slow tail latency :: shadow_verdict([{"agreed": True, "prod_ms": 400, "cand_ms": 400, "prod_cost": 0.02, "cand_cost": 0.01}] * 18 + [{"agreed": True, "prod_ms": 420, "cand_ms": 900, "prod_cost": 0.02, "cand_cost": 0.01}] * 2)["reasons"] == ["too_slow"]
Handles empty input :: shadow_verdict([])["reasons"] == ["empty"]
=== helpers
=== hint
Use `p95_prod = percentile([p["prod_ms"] for p in pairs], 95)` and `p95_cand = percentile([p["cand_ms"] for p in pairs], 95)`. Guard division by zero on `p95_prod` and `prod_total = sum(p["prod_cost"] for p in pairs)`. Append `"disagreement_too_high"` and/or `"too_slow"` to `reasons`, and set `promote = not reasons`.
=== solution
from tail import percentile

def shadow_verdict(pairs: list[dict], max_disagree: float = 0.05, max_latency_ratio: float = 1.25) -> dict:
    if not pairs:
        return {"promote": False, "disagree_rate": 0.0, "latency_ratio": 0.0, "cost_savings": 0.0, "reasons": ["empty"]}
    disagree = sum(not p["agreed"] for p in pairs) / len(pairs)
    p95_prod = percentile([p["prod_ms"] for p in pairs], 95)
    p95_cand = percentile([p["cand_ms"] for p in pairs], 95)
    ratio = (p95_cand / p95_prod) if p95_prod else 0.0
    prod_cost = sum(p["prod_cost"] for p in pairs)
    cand_cost = sum(p["cand_cost"] for p in pairs)
    savings = (1.0 - cand_cost / prod_cost) if prod_cost else 0.0
    reasons = []
    if disagree > max_disagree:
        reasons.append("disagreement_too_high")
    if ratio > max_latency_ratio:
        reasons.append("too_slow")
    return {
        "promote": not reasons,
        "disagree_rate": round(disagree, 4),
        "latency_ratio": round(ratio, 4),
        "cost_savings": round(savings, 4),
        "reasons": reasons,
    }
```

## What you have now

A test on real requests in which nobody can be harmed. If the new model passes, the next step is a small share of real users. If not, nobody has noticed anything.

These were the individual tools. In the second stage they get a watchman, who uses them day and night.

```work Priya, platform lead
"We want to swap our main summariser to a new cheaper model before Monday. Should we just run a 10% canary?"
- "Yes, 10% is small enough that nobody will notice." >> 10% of live traffic on a busy product is thousands of users hitting a broken model if an unforeseen edge case fails.
+ "Run it in shadow mode for 24 hours first. Zero users see it while we verify agreement, p95 latency, and cost on real traffic, then promote to canary." >> Shadow mode catches real-world distribution surprises safely before a single customer is exposed.
- "Just run our 50-case offline eval set and cut over 100%." >> Static eval sets miss live formatting quirks, sudden topic shifts, and real tail latency.
```
