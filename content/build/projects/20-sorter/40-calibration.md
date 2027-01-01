---
title: Choose the threshold by what mistakes cost
stage: The parts that do the work
file: calibration.py
gives: A cutoff chosen from real costs, not from a feeling
prod: Don't just pick 0.7 because it sounds right. Try different thresholds on labelled examples and work out what each one costs you. Sending a billing dispute to the wrong team might cost $25 in lost business, while asking a bigger model costs $0.02. Do it again when the model or the kind of messages changes.
deep: machine-learning#Calibration: can you believe the score? | machine-learning#Metrics match costs | evaluation#Slices
---
Below which confidence should the cascade ask the large model? In meetings, somebody usually says 0.7, because it sounds reasonable. But a number that is right for one company can be terrible for another. What matters is the price of the two ways to be wrong.

## Two prices

- Asking the large model costs a little each time, say $0.02.
- Accepting a wrong answer costs much more. A customer waits, two teams look at the message, and somebody apologises. Say $20.

One mistake costs as much as a thousand questions to the large model. So with these prices you should ask often. If a mistake cost only 5 cents, you should hardly ever ask.

## Try every cutoff and add up

You need some examples for which you know the confidence **and** whether the answer was right. Then calculate the cost for one cutoff:

- Confidence below the cutoff: you pay for asking.
- At or above it, and wrong: you pay for the mistake.
- At or above it, and right: it costs nothing.

```python
scored = [(0.9, True), (0.8, False), (0.4, True)]
ask, mistake = 1, 20

for cutoff in [0.0, 0.5, 0.85]:
    cost = 0
    for confidence, correct in scored:
        if confidence < cutoff:
            cost += ask
        elif not correct:
            cost += mistake
    print(cutoff, "costs", cost)
```

```output
0.0 costs 20
0.5 costs 21
0.85 costs 2
```

Repeat this for all cutoffs and keep the cheapest. Trying all values in turn is called a **sweep**.

Two details. First, the list also contains 1.01. No confidence is that high, so it means "always ask". Second, to keep the best value so far, start with a cost of `float("inf")`, which is infinity. Every real cost is lower than that.

```predict
Q: Calling the large model costs $0.02. Sending a billing ticket to the wrong team costs $20.00. What should happen to the threshold?
- Keep it at 0.50, that is the middle >> The middle has no special meaning. At 0.50 you save cents and risk twenty dollars.
+ Raise it, and pass on everything that is not nearly certain >> A mistake costs as much as a thousand calls, so asking is cheap insurance.
- Lower it when there is more traffic >> With more traffic both costs grow equally. Only their ratio decides.
```

```build
=== task
`pick_cascade_threshold(scored, wrong_cost, escalate_cost)` receives pairs of `(confidence, correct)`. At the moment it always uses 0.7.

1. Try each cutoff in 0.0, 0.1, … 1.0, and then 1.01.
2. Calculate the total cost as in the example.
3. Keep the cheapest. If two cost the same, keep the **lower** cutoff.
4. Return `(best_cutoff, min_cost)`, with the cost rounded to 4 decimals.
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

## What you have now

A threshold you can defend in a meeting, because you can show the calculation. Do it again when the model, the prices or the kind of messages change.

The parts are finished. What the program still lacks is a way to learn. People correct its mistakes every day, and those corrections are too valuable to throw away.

```work Nadia, support lead
"Our fast classifier is 88% accurate at confidence 0.65, so why are we paying to escalate those tickets?"
- "Good point. 88% sounds solid, let's drop the cutoff to 0.60." >> Without checking the cost of the remaining 12% errors, "sounds solid" can cost far more in rework than the LLM calls it saves.
+ "Let's check the math: 12% wrong at $25 a miss costs $3.00 per ticket, while escalating costs $0.02." >> Expected value turns gut-feel arguments into clear arithmetic everyone on the team can agree on.
- "Never escalate. Just retrain the fast model until it hits 100%." >> Ambiguous tickets never hit 100%; a well-calibrated cascade handles the easy 80% cheaply and protects customers on the messy 20%.
```
