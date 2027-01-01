---
title: Check an LLM judge before you trust it
stage: The parts that do the work
file: judgecal.py
gives: A test that catches judges who say yes to everything
prod: A judge that says yes to everything gives you a lovely pass rate and lets bad answers through. Before you let one block releases, have people label 50 to 100 examples and see how often the judge agrees. Pay most attention to the bad answers it passed.
deep: llm-judges#Validate against people | llm-judges#Correct the score of an imperfect judge | llm-judges#Known biases
---
Is this summary faithful to the text? Is this reply polite? Code cannot decide that. So teams ask a language model to do the grading, an [[llm-judge]]. It is quick and can judge nearly anything. But it is a model as well, and it makes mistakes. Before the judge examines others, it has to pass an exam itself.

## Compare it with people

Let people grade 50 to 100 answers, and let the judge grade the same ones. Then compare. The obvious number is how often they agree, and it can be badly misleading:

```python
human = [True] * 90 + [False] * 10
lazy_judge = [True] * 100
agree = sum(h == j for h, j in zip(human, lazy_judge)) / 100
caught = sum(not h and not j for h, j in zip(human, lazy_judge))
print(f"agreement {agree:.0%}, bad answers caught: {caught} of 10")
```

```output
agreement 90%, bad answers caught: 0 of 10
```

This judge approves everything. It agrees in 90% of cases, simply because most answers are good. It has never found a mistake.

## Ask two questions separately

- Of the answers that people found **good**, how many did the judge pass? This is the *true positive rate*, **TPR**.
- Of the answers that people found **bad**, how many did it reject? This is the *true negative rate*, **TNR**.

You count four cases:

| | judge: good | judge: bad |
|---|---|---|
| **human: good** | tp | fn |
| **human: bad** | fp | tn |

Then `TPR = tp / (tp + fn)`, and `TNR = tn / (tn + fp)`. The lazy judge has a TPR of 1.0 and a TNR of 0.0, and is found out at once. `fp`, the **false passes**, are the most dangerous ones: bad answers that reach your users with a stamp of approval.

`True` and `False` can be counted directly:

```python
pairs = [(True, True), (True, False), (False, True), (False, False), (False, True)]
print(sum(h and j for h, j in pairs), sum(not h and j for h, j in pairs))
```

```output
1 2
```

```predict
Q: A judge has a TPR of 0.60 and a TNR of 0.98. What is it like?
- It approves too much >> Then the TNR would be low.
+ It is very strict: it finds nearly all bad answers, but rejects many good ones too >> Your system looks worse than it is, and people will look for mistakes that do not exist.
- It is guessing >> With guessing, both would be around 0.5.
```

```build
=== task
`calibrate_judge(pairs, min_tnr, min_tpr)` receives pairs of `(human_pass, judge_pass)`. At the moment it only looks at the agreement.

1. Count `tp`, `tn`, `fp` and `fn`.
2. Calculate `agreement`, `tpr` and `tnr`, rounded to 4 decimals. If there is nothing to divide by, a rate is 1.0.
3. `false_passes` is `fp`. `trusted` is true only if **both** rates reach their minimum. Without any pairs, all numbers are 0 and `trusted` is `False`.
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

## What you have now

An exam for the examiner. Repeat it when you change the judge's prompt or its model.

You now have marks you can rely on. The next step is to look behind the total.

```work Maya, tech lead
"Our new LLM judge has 92% agreement with human reviewers, so let's wire it into GitHub Actions today."
- "92% is great. Let's turn on blocking CI checks." >> Check the failure catch rate (TNR) first. If 90% of your suite already passes, 92% agreement can still mean the judge misses most real bugs.
+ "Let's inspect TPR and TNR separately first. We need to know what share of real failures it catches before letting it block or approve releases." >> Validating both sides of the confusion matrix prevents rubber-stamp judges from giving false confidence.
- "Use two LLM judges and average their scores." >> Averaging two uncalibrated judges can amplify shared biases (like preferring longer answers) without fixing failure recall.
```
