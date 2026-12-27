---
title: Pick a threshold from real costs
stage: The parts that do the work
file: calibration.py
gives: A cascade cutoff chosen from real mistake costs, not a guess
prod: Production ticket routers and fraud filters never hard-code `confidence >= 0.7`. Teams sweep thresholds on a held-out calibration set against actual business costs (a misrouted billing dispute can cost $25 in customer churn while calling a larger fallback model costs $0.02), and re-calibrate whenever the model or traffic mix shifts.
deep: machine-learning#Calibration: can you believe the score? | machine-learning#Metrics match costs | evaluation#Slices
---
In the last step you wired up a [[cascade]] that accepts a fast model's guess above a confidence cutoff and escalates everything below it to a slower, pricier model. That raises the question every team argues over in code review: should the cutoff be `0.60`, `0.75`, or `0.90`?

Guessing a round number usually backfires. If escalating to the large model costs `$0.02` while letting a wrong auto-route slip through costs `$20.00` in support rework, one bad shortcut wipes out a thousand cheap wins. Instead of guessing, you sweep candidate thresholds over real scored examples and pick the cutoff that minimizes total cost: every example below the cutoff pays `escalate_cost`, and every wrong auto-accepted example at or above the cutoff pays `wrong_cost`.

```predict
Q: Calling the big fallback model costs $0.02. Sending a billing ticket to the wrong team costs $20.00. What should happen to your cascade threshold?
- Keep it at 0.50 to maximise speed >> At 0.50 you save pennies on fast calls while paying $20 every time a coin-flip guess misses.
+ Raise it high, escalating anything that is not nearly certain >> Because a mistake is 1,000x pricier than a fallback call, escalating borderline tickets is massively cheaper overall.
- Lower it when traffic grows >> Higher volume multiplies mistake costs just as fast as API costs: the optimal cutoff depends on the cost ratio, not traffic size.
```

```build
=== task
Given `scored` as `(confidence, correct)` pairs plus `wrong_cost` and `escalate_cost`, test every candidate cutoff in `[0.0, 0.1, ..., 1.0]` plus `1.01` (escalate everything). Accept when `confidence >= cutoff`; escalate otherwise. Return `(best_cutoff, min_cost)` rounded to 4 decimals, breaking ties in favour of the lower cutoff.
=== starter
def pick_cascade_threshold(scored: list[tuple[float, bool]], wrong_cost: float, escalate_cost: float) -> tuple[float, float]:
    cutoff = 0.7
    cost = 0.0
    for conf, ok in scored:
        if conf < cutoff:
            cost += escalate_cost
        elif not ok:
            cost += wrong_cost
    return cutoff, round(cost, 4)
=== lines
cutoff = 0.7 :: Hard-coding `0.7` ignores the actual cost ratio. Test every tenth from `0.0` through `1.0` plus `1.01` (always escalate) and keep the cheapest cutoff.
if conf < cutoff :: Below the cutoff you pay `escalate_cost` (and assume the fallback gets it right). At or above the cutoff, a wrong guess costs `wrong_cost` while a right guess costs `0`.
return cutoff, round(cost, 4) :: Track the lowest cost seen across all candidate cutoffs. Check candidates from lowest to highest with strict `<` so ties automatically keep the lower cutoff.
=== check
High mistake cost escalates uncertain rows :: pick_cascade_threshold([(0.95, True), (0.85, True), (0.65, False), (0.55, False)], 20.0, 0.02) == (0.7, 0.04)
Cheap mistakes accept more rows :: pick_cascade_threshold([(0.95, True), (0.65, False), (0.55, True)], 0.05, 0.10) == (0.0, 0.05)
All wrong escalates everything :: pick_cascade_threshold([(1.0, False), (0.9, False)], 10.0, 0.5) == (1.01, 1.0) :: Cutoff `1.01` lets the router escalate even a `1.0` score when the model is badly miscalibrated.
Tie goes to lower cutoff :: pick_cascade_threshold([(0.9, True), (0.2, True)], 10.0, 1.0) == (0.0, 0.0)
=== helpers
=== hint
Build `candidates = [round(i / 10, 1) for i in range(11)] + [1.01]`. For each `c`, sum `escalate_cost if conf < c else (0.0 if ok else wrong_cost)` and update `(best_c, best_cost)` only when `total < best_cost`.
=== solution
def pick_cascade_threshold(scored: list[tuple[float, bool]], wrong_cost: float, escalate_cost: float) -> tuple[float, float]:
    candidates = [round(i / 10, 1) for i in range(11)] + [1.01]
    best_c, best_cost = candidates[0], float("inf")
    for c in candidates:
        total = 0.0
        for conf, ok in scored:
            if conf < c:
                total += escalate_cost
            elif not ok:
                total += wrong_cost
        if total < best_cost:
            best_c, best_cost = c, total
    return best_c, round(best_cost, 4)
```

```work Nadia, support lead
"Our fast classifier is 88% accurate at confidence 0.65, so why are we paying to escalate those tickets?"
- "Good point. 88% sounds solid, let's drop the cutoff to 0.60." >> Without checking the cost of the remaining 12% errors, "sounds solid" can cost far more in rework than the LLM calls it saves.
+ "Let's check the math: 12% wrong at $25 a miss costs $3.00 per ticket, while escalating costs $0.02." >> Expected value turns gut-feel arguments into clear arithmetic everyone on the team can agree on.
- "Never escalate. Just retrain the fast model until it hits 100%." >> Ambiguous tickets never hit 100%; a well-calibrated cascade handles the easy 80% cheaply and protects customers on the messy 20%.
```
