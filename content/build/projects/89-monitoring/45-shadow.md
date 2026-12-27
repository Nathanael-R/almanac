---
title: Test a new model on live traffic without risking users
stage: The parts that do the work
file: shadow.py
gives: A shadow-mode traffic gate that catches regressions before any user sees them
prod: Before swapping a frontier model for a cheaper or fine-tuned replacement, teams replay 5%–10% of real production traffic in shadow mode, serving the proven model to users while asynchronously scoring the candidate's disagreement rate, p95 latency ratio, and cost savings so surprises surface on dashboards instead of in customer support tickets.
deep: deployment#Canary, with numbers | agents-and-experiments#Offline and online | observability#Alerts worth waking up for
---
Offline evaluation sets are essential, yet they always lag behind what users actually type today. When you want to switch to a 5x cheaper model or a rewritten prompt, pushing it straight to even 10% of live customers means real people absorb the fallout if a new edge case breaks.

**Shadow mode** lets you test on real production traffic with zero user risk. Your service answers the customer using the proven production model as usual, and asynchronously sends a sampled copy of the same request to the candidate model in the background. Once you collect enough paired runs, an automated gate compares quality agreement, candidate regressions, tail latency (`p95`), and net cost savings to decide whether the candidate earned promotion to a live canary.

```predict
Q: Your shadow candidate cuts token cost by 65%, agrees with production on 97% of live requests, yet has a p95 latency 2.1x slower than production. Should your automated gate promote it?
- Yes, 65% cost savings and 97% agreement is a clear win >> Doubling tail latency silently breaks user experience and can trip downstream timeouts under peak load.
+ No. Hold promotion until tail latency meets the latency ratio cap, or route only non-interactive background jobs to it >> A promotion gate must enforce quality, tail latency, and cost together so one hidden regression does not slip past a headline win.
- Yes, average latency is probably still fine >> Users feel p95 tail latency, not averages.
```

```build
=== task
Write `shadow_verdict(pairs: list[dict], max_disagree: float = 0.05, max_latency_ratio: float = 1.25) -> dict`. Each pair has `agreed` (bool), `prod_ms`, `cand_ms`, `prod_cost`, `cand_cost`. Compute `disagree_rate` (share where `not agreed`), `latency_ratio` (`p95(cand_ms) / p95(prod_ms)` using `percentile` from `tail.py`), and `cost_savings` (`1 - sum(cand_cost) / sum(prod_cost)`). Return `{"promote": bool, "disagree_rate": float, "latency_ratio": float, "cost_savings": float, "reasons": list[str]}` rounded to 4 decimals. Add `"disagreement_too_high"` if `disagree_rate > max_disagree`, `"too_slow"` if `latency_ratio > max_latency_ratio`, and `"empty"` if `pairs` is empty. `promote` is `len(reasons) == 0`.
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

```work Priya, platform lead
"We want to swap our main summariser to a new cheaper model before Monday. Should we just run a 10% canary?"
- "Yes, 10% is small enough that nobody will notice." >> 10% of live traffic on a busy product is thousands of users hitting a broken model if an unforeseen edge case fails.
+ "Run it in shadow mode for 24 hours first. Zero users see it while we verify agreement, p95 latency, and cost on real traffic, then promote to canary." >> Shadow mode catches real-world distribution surprises safely before a single customer is exposed.
- "Just run our 50-case offline eval set and cut over 100%." >> Static eval sets miss live formatting quirks, sudden topic shifts, and real tail latency.
```
