---
title: Grade the model judge before trusting it
stage: The parts that do the work
file: judgecal.py
gives: A calibration check that catches lenient or biased LLM judges before they run in CI
prod: Using an uncalibrated LLM-as-a-judge in CI is one of the fastest ways to ship silent regressions: a rubber-stamping judge approves broken outputs while inflating your dashboard pass rate. Production eval teams in Braintrust, Langfuse, or custom pipelines score their judge against 50–100 human-labelled examples first, tracking true-positive rate (TPR), true-negative rate (TNR), and false-pass rate before turning on automated gating.
deep: llm-judges#Validate against people | llm-judges#Correct the score of an imperfect judge | llm-judges#Known biases
---
Deterministic graders (`contains_answer`, `number_close`) are rock-solid for structured fields, yet open-ended summaries, tone checks, and faithfulness require a model judge. The catch is that an [[llm-judge|LLM judge]] is itself a fallible classifier: it can rubber-stamp fluent hallucinations (high false-pass rate) or penalise concise correct answers.

Before you let a judge gate pull requests, you grade the judge against human labels. Computing raw agreement alone is misleading: if 90% of your examples already pass, a lazy judge that always outputs `True` scores 90% agreement while catching **zero** real bugs! Measuring true-positive rate (TPR), true-negative rate (TNR: how many real failures it actually catches), and false-pass count exposes a rubber-stamping judge immediately.

```predict
Q: On 100 human-labelled answers, 90 are good and 10 are bad. Your LLM judge always outputs `True`. What is its agreement, and should you ship it?
- 90% agreement, strong enough for CI >> A judge that says `True` to everything catches 0 out of 10 real bugs; its true-negative rate (TNR) is 0%.
+ 90% agreement but 0% true-negative rate: never ship it >> Class imbalance hides rubber-stamping behind high raw accuracy; always check TNR (failure catch rate) separately.
- 50% agreement >> Raw agreement is 90/100, which is exactly why raw agreement alone is a dangerous metric.
```

```build
=== task
Write `calibrate_judge(pairs: list[tuple[bool, bool]], min_tnr: float = 0.85, min_tpr: float = 0.85) -> dict` where each pair is `(human_pass, judge_pass)`. Compute `agreement`, `tpr` (share of `human_pass == True` that the judge also passed, or `1.0` if none), `tnr` (share of `human_pass == False` that the judge also failed, or `1.0` if none), `false_passes` (count where `not human_pass and judge_pass`), and `trusted` (`tpr >= min_tpr and tnr >= min_tnr` and `bool(pairs)`). Round rates to 4 decimals.
=== starter
def calibrate_judge(pairs: list[tuple[bool, bool]], min_tnr: float = 0.85, min_tpr: float = 0.85) -> dict:
    if not pairs:
        return {"agreement": 0.0, "tpr": 0.0, "tnr": 0.0, "false_passes": 0, "trusted": False}
    agree = sum(h == j for h, j in pairs) / len(pairs)
    return {"agreement": round(agree, 4), "tpr": 1.0, "tnr": 1.0, "false_passes": 0, "trusted": agree >= 0.85}
=== lines
return {"agreement": round(agree, 4) :: Raw agreement hides a judge that always approves failures. Count `tp`, `tn`, `fp` (`not h and j`), and `fn` (`h and not j`), then compute `tpr = tp / (tp + fn)` and `tnr = tn / (tn + fp)` separately.
=== check
Catches rubber-stamp judge :: calibrate_judge([(True, True)] * 9 + [(False, True)]) == {"agreement": 0.9, "tpr": 1.0, "tnr": 0.0, "false_passes": 1, "trusted": False}
Trusts balanced accurate judge :: calibrate_judge([(True, True)] * 9 + [(True, False)] + [(False, False)] * 9 + [(False, True)]) == {"agreement": 0.9, "tpr": 0.9, "tnr": 0.9, "false_passes": 1, "trusted": True}
Rejects overly harsh judge :: calibrate_judge([(True, False)] * 3 + [(True, True)] * 7 + [(False, False)] * 10)["trusted"] is False
Handles empty set :: calibrate_judge([])["trusted"] is False
=== helpers
=== hint
Count `tp = sum(h and j for h, j in pairs)`, `tn = sum(not h and not j for h, j in pairs)`, `fp = sum(not h and j for h, j in pairs)`, `fn = sum(h and not j for h, j in pairs)`. Then `tpr = tp / (tp + fn) if (tp + fn) else 1.0` and `tnr = tn / (tn + fp) if (tn + fp) else 1.0`.
=== solution
def calibrate_judge(pairs: list[tuple[bool, bool]], min_tnr: float = 0.85, min_tpr: float = 0.85) -> dict:
    if not pairs:
        return {"agreement": 0.0, "tpr": 0.0, "tnr": 0.0, "false_passes": 0, "trusted": False}
    tp = sum(h and j for h, j in pairs)
    tn = sum(not h and not j for h, j in pairs)
    fp = sum(not h and j for h, j in pairs)
    fn = sum(h and not j for h, j in pairs)
    agree = (tp + tn) / len(pairs)
    tpr = tp / (tp + fn) if (tp + fn) else 1.0
    tnr = tn / (tn + fp) if (tn + fp) else 1.0
    return {
        "agreement": round(agree, 4),
        "tpr": round(tpr, 4),
        "tnr": round(tnr, 4),
        "false_passes": fp,
        "trusted": tpr >= min_tpr and tnr >= min_tnr,
    }
```

```work Maya, tech lead
"Our new LLM judge has 92% agreement with human reviewers, so let's wire it into GitHub Actions today."
- "92% is great. Let's turn on blocking CI checks." >> Check the failure catch rate (TNR) first. If 90% of your suite already passes, 92% agreement can still mean the judge misses most real bugs.
+ "Let's inspect TPR and TNR separately first. We need to know what share of real failures it catches before letting it block or approve releases." >> Validating both sides of the confusion matrix prevents rubber-stamp judges from giving false confidence.
- "Use two LLM judges and average their scores." >> Averaging two uncalibrated judges can amplify shared biases (like preferring longer answers) without fixing failure recall.
```
