---
title: How often is it right?
stage: The parts that do the work
file: fieldscore.py
gives: A number per field, so you know what may run without a person
prod: Whole-document accuracy sets your [[straight-through-rate|straight-through rate]] (the share of invoices that can clear without a human touching them), which is the exact figure a finance or operations team will ask you for before signing off.
deep: evaluation#Three kinds of grader | machine-learning#Metrics match costs
---
Testing an extractor on three sample invoices and saying *"looks solid"* is not an evaluation: you need real numbers against a ground-truth set before trusting it with live data. Even then, one headline percentage can mislead you badly, because different fields carry very different stakes: a mangled reference code is a minor annoyance, while a wrong payment total moves real money to the wrong place.

Measuring accuracy **per field** shows you exactly where the model slips, and measuring **whole-document accuracy** tells you how often a human has to intervene. Even if five fields are each 95% accurate, the chance that all five are right on the same invoice is only about 77%, meaning nearly one document in four still needs a fix.

```build
=== task
`by_field` returns the share of correct values for each field. `all_right` returns the share of documents in which **every** field is correct.
=== starter
def by_field(got: list[dict], right: list[dict]) -> dict[str, float]:
    return {}

def all_right(got: list[dict], right: list[dict]) -> float:
    scores = by_field(got, right)
    return sum(scores.values()) / len(scores)
=== lines
return {} :: For each field in the right answers: how many documents agree? Correctly saying `None` counts as correct. Inventing is an error, and so is leaving out.
sum(scores.values()) :: The average over fields hides the truth. With five fields at 95% each, about one document in four has a mistake somewhere: 0.95⁵ is 0.77. People fix documents, not fields.
=== check
Counts per field :: by_field([{"a": 1, "b": 2}, {"a": 1, "b": 9}], [{"a": 1, "b": 2}, {"a": 1, "b": 3}]) == {"a": 1.0, "b": 0.5}
Null can be right :: by_field([{"a": None}], [{"a": None}]) == {"a": 1.0}
A missing key is wrong unless null was right :: by_field([{}], [{"a": 5}]) == {"a": 0.0}
Whole documents :: all_right([{"a": 1, "b": 9}, {"a": 1, "b": 3}], [{"a": 1, "b": 2}, {"a": 1, "b": 3}]) == 0.5
=== hint
`sum(g.get(f) == r[f] for g, r in zip(got, right)) / len(right)` for one field `f`.
=== solution
def by_field(got: list[dict], right: list[dict]) -> dict[str, float]:
    return {f: sum(g.get(f) == r[f] for g, r in zip(got, right)) / len(right) for f in right[0]}

def all_right(got: list[dict], right: list[dict]) -> float:
    return sum(all(g.get(f) == r[f] for f in r) for g, r in zip(got, right)) / len(right)
```

```play One call, or with repair?
look :: See which documents the second call rescues. Does a third one add anything?
pick limit = 1:One, 2:Two, 3:Three :: Calls allowed per document
===
from invoices import INVOICES, model
from repairing import extract
from fieldscore import by_field, all_right
import view
got = [extract(t, model, limit) for t, _ in INVOICES]
s = by_field([g["data"] for g in got], [r for _, r in INVOICES])
view.bars([(f, v, f"{v:.0%}", "good" if v == 1 else "bad") for f, v in s.items()], "Correct, per field")
view.figures([("Fully correct documents", f"{all_right([g['data'] for g in got], [r for _, r in INVOICES]):.0%}"), ("Sent to a person", sum(g["review"] for g in got))])
```

```work Marta, finance
"The reader is 95% accurate, so we can let it pay invoices alone?"
- "Yes, people make mistakes too." >> 95% of what? If it is per field, one invoice in four may contain an error.
+ "95% per field. For totals I want a check against the document, and a person above 1,000 euros." >> You asked what the number means, and put the human where a mistake is expensive.
- "Let's wait for a better model." >> A better model still invents sometimes. The check and the limit are what make it safe.
```
