---
title: Measure accuracy per field and per document
stage: The parts that do the work
file: fieldscore.py
gives: A number per field, so you know what may run without a person
prod: The finance team will ask how many invoices go through without anyone touching them. That's the [[straight-through-rate|straight-through rate]], and you can only work it out if you score whole documents.
deep: evaluation#Three kinds of grader | machine-learning#Metrics match costs
---
You have tried the program on three invoices, and they look right. Is that enough to pay invoices automatically? To answer this, you need examples for which you **know** the right answer, and a way to count.

## Two different questions

**How reliable is each field?** A wrong reference number is annoying. A wrong total costs money. If you count per field, you see where the program is weak.

**How many documents are completely right?** This is what the people in accounting want to know, because they have to open every document with a mistake in it.

The two numbers differ more than you might expect:

```python
for fields in [1, 5, 10]:
    print(f"{fields} fields at 95% each -> {0.95 ** fields:.0%} of documents without a mistake")
```

```output
1 fields at 95% each -> 95% of documents without a mistake
5 fields at 95% each -> 77% of documents without a mistake
10 fields at 95% each -> 60% of documents without a mistake
```

With five fields, nearly every fourth document has an error somewhere, although "95%" sounds excellent. The share that needs no human help is called the [[straight-through-rate]].

## Counting with True and False

In a sum, `True` counts as 1 and `False` as 0. So you can add up comparisons directly. `all(...)` is true if every item is true:

```python
got = {"total": 5, "date": "x"}
right = {"total": 5, "date": "y"}
checks = [got.get(field) == right[field] for field in right]
print(checks, sum(checks), all(checks))
```

```output
[True, False] 1 False
```

One subtle point: if the right answer is `None` and the program says `None`, that is **correct**. Saying honestly that something is missing counts as much as finding it.

```predict
Q: Program A has 98% per field, with its mistakes spread over many documents. Program B has 96% per field, but all its mistakes are in a few unreadable scans. Which one causes less work?
- A, 98 is more than 96 >> People correct documents, not fields. Spread mistakes touch many documents.
+ Probably B >> Few documents contain all of its mistakes, so most need no attention. Measure whole documents to be sure.
- Both the same >> The number per field does not tell you how the mistakes are distributed.
```

```build
=== task
Both functions receive two lists of dictionaries, the results and the right answers, in the same order.

- `by_field(got, right)` returns, for each field, the share of documents in which it is correct.
- `all_right(got, right)` returns the share of documents in which **every** field is correct. At the moment it returns the average over the fields, which looks far too good.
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

## What you have now

You can say how good your program is, and in the way that matters to the people who use it. If someone tells you "95% accurate", you now ask: of the fields, or of the documents?

One invoice at a time is covered. The rest of the project turns it into a job that runs every night.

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
