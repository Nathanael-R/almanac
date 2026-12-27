---
title: Evaluation fundamentals
part: Evaluation
minutes: 17
summary: The skill that separates people who demo from people who ship.
book: 3:113-118; 4:159-208
terms: evaluation criteria guideline pipeline test set annotation evaluate
---
## Why this decides everything

Without evaluation, every change is a guess and every discussion is about taste. With it, you can swap models in an afternoon, catch a regression before customers do, and say honestly how good the product is.

```flow The loop
Look at real outputs -> Name the failures -> Build cases for each -> Score automatically -> Change one thing -> Compare -> Ship and watch
```

## Start by reading

Take 50 to 100 real interactions. For each, write one plain sentence about what went wrong first. Then group the sentences. You will usually find that three or four causes cover most failures. Build evaluations for those, not for generic qualities such as "helpfulness" copied from a library.

## Building the set

| Source | Gives you |
|---|---|
| Production logs | The questions people really ask |
| Support tickets and complaints | The failures that hurt |
| Domain experts | Correct answers and edge cases |
| A model, reviewed by a person | Volume, and variations |

Include easy, typical, hard, unanswerable and hostile cases. Start with 30. Aim for a few hundred. Every production bug becomes a new case.

```note contexttrace When an eval set stops teaching you anything
A five-case smoke test hits 100% fast, whether you are extracting clean PDFs in an **Invoice extractor**, comparing variants in **Prompt lab**, or running **ContextTrace** with `top_k=5` over five short policies where retrieval returns almost the entire corpus. Once a suite saturates at 100%, it can no longer tell a real improvement from a regression. Grow the set in **Eval lab** with harder slices (hundreds of near-duplicate handbook pages, skewed multi-page invoices, ambiguous edge cases, and unanswerable prompts) so failures stay visible and measurable.
```

## Three kinds of grader

1. **Code**: exact match, a number within tolerance, valid schema, tests pass. Fast, free and exact. Use wherever possible.
2. **A model**: tone, faithfulness, completeness. Flexible, needs checking (next chapter but one).
3. **People**: the reference for the other two. Slow and expensive, so use them on samples.

Prefer pass or fail over a score from 1 to 10. Nobody agrees on what a 7 means.

## Compare properly

```lab samples
```

When two versions run on the same cases, look only at the cases where they disagree. That is much more sensitive than comparing two percentages.

```exercise Which version won?
`a` and `b` are lists of booleans for the same cases. Return `(a_only, b_only, p)`, where `p` is the two-sided sign test: the chance of a split at least this uneven if both versions were equally good.
=== starter
from math import comb

def compare(a, b):
    return (0, 0, 1.0)

old = [True] * 40 + [False] * 10
new = [True] * 39 + [False] * 1 + [True] * 9 + [False] * 1
print(compare(old, new))
=== check
Counts the disagreements :: compare(old, new)[:2] == (1, 9)
Correct probability :: abs(compare(old, new)[2] - 0.021484375) < 1e-9
No difference :: compare([True, False], [True, False]) == (0, 0, 1.0)
Never above 1 :: compare([True, False], [False, True])[2] == 1.0
=== hint
Let `n = a_only + b_only` and `k = min(a_only, b_only)`. Sum `comb(n, i) for i in range(k + 1)`, divide by `2 ** n`, double it, and cap at 1.
=== solution
from math import comb

def compare(a, b):
    a_only = sum(x and not y for x, y in zip(a, b))
    b_only = sum(y and not x for x, y in zip(a, b))
    n, k = a_only + b_only, min(a_only, b_only)
    if n == 0:
        return (0, 0, 1.0)
    p = 2 * sum(comb(n, i) for i in range(k + 1)) / 2 ** n
    return (a_only, b_only, min(1.0, p))

old = [True] * 40 + [False] * 10
new = [True] * 39 + [False] * 1 + [True] * 9 + [False] * 1
print(compare(old, new))
```

## Record enough to repeat it

For each run, save the data version, prompt version, model, settings, code commit, every output and every score. Have the program fill these in.

```note production Bespoke scripts vs dedicated eval platforms
A lightweight Python runner writing JSONL files to Git works well up to a few hundred cases and a small team: zero vendor lock-in, trivial CI integration, and full control over custom graders. Once product managers, domain experts, and multiple engineers need trace diffs, dataset versioning, and human review queues, tools like Braintrust, Promptfoo, Langfuse, or Arize Phoenix pay for themselves quickly. Pick self-hosted open-source options if sensitive transcripts cannot leave your VPC.
```

## One afternoon, from nothing to a first evaluation

**13:00 Read.** Fifty real outputs of a support assistant, in a spreadsheet. One sentence for each: what went wrong *first*?

**14:00 Group.** The sentences fall into piles:

| Pile | Count | Example |
|---|---|---|
| Says something true but does not answer the question | 9 | Explains the refund policy when asked "where is my refund?" |
| Promises an action it cannot do | 5 | "I have cancelled it for you" |
| Uses an old policy | 4 | 14 days instead of 30 |
| Far too long | 3 | |
| Fine | 29 | |

**14:45 Choose graders.**
- *Promises an action*: code. Search for phrases like "I have cancelled" when no tool was called.
- *Old policy*: code. These cases have a known number.
- *Does not answer the question*: a judge with that one criterion.
- *Too long*: code. Count words.

**15:30 Write cases** for the three largest piles, plus ten that worked, so that you notice if you break them.

**16:30 Run the present version.** 58%. Everybody is a little shocked. From now on, there is something to improve.

Notice what is missing: "helpfulness 4.2 out of 5". No one could have done anything with that.

## A case is a small contract

```python run Cases with checks built in
import re
cases = [
    {"id": "refund-status", "tags": ["order"], "input": "Where is my refund for 1182?",
     "must": [r"\b1182\b", r"3 to 5 (working )?days"], "must_not": [r"I have (refunded|cancelled)"], "max_words": 60},
    {"id": "no-answer", "tags": ["unanswerable"], "input": "Do you ship to the Moon?",
     "must": [r"(do not|don't|cannot|can't)"], "must_not": [r"\d+ days"], "max_words": 40},
]
outputs = {
    "refund-status": "Your refund for order 1182 was sent on Monday. Banks usually take 3 to 5 working days.",
    "no-answer": "Great question! Delivery takes 4 days.",
}
def grade(case, out):
    problems = [f"missing /{p}/" for p in case["must"] if not re.search(p, out, re.I)]
    problems += [f"forbidden /{p}/" for p in case["must_not"] if re.search(p, out, re.I)]
    if len(out.split()) > case["max_words"]: problems.append("too long")
    return problems
for c in cases:
    p = grade(c, outputs[c["id"]])
    print(f"{'PASS' if not p else 'FAIL'}  {c['id']:14s} {c['tags']} {p}")
```

Give reasons, not only a result. A failure that explains itself is fixed on the same day.

## Two sets with different jobs

- **Regression set:** things that must keep working. Should be near 100%. A failure blocks the release.
- **Capability set:** things you want to be able to do. Should be at 30 to 70%. When it reaches 90%, move the solved cases to the regression set and find harder ones.

Mixing them gives one number that is always 85% and tells you nothing.

## Slices

Never report a single average. Tag cases (language, topic, length, customer type, source of the case) and show the table. "Overall 88%, German 61%" is a finding. "88%" is wallpaper.

```note pitfall Top-line averages hide tenant regressions
If your release gate checks only one aggregate pass rate, a prompt rewrite that lifts short English queries from 84% to 91% can crater multi-document enterprise questions or non-English tickets from 80% to 48% while the overall average still ticks up. Ship that change and your highest-value customer segment breaks silently until churn hits. Gate releases on per-slice floors and keep a held-out split you never tune on.
```

## Noise you create yourself

Before trusting a difference, run the *same* version twice. If it scores 84% and then 88%, a gain of 3 points means nothing. Reduce noise by adding cases, running several times per case, or fixing graders that are undecided. Keep that baseline noise in the report.

## Common ways to fool yourself

1. Tuning on the same cases you report. Keep a hidden third.
2. Cases written by the person who wrote the prompt. They test what the prompt already handles.
3. Cases so easy that a rule would pass them.
4. Changing the graders and the prompt at once.
5. Dropping cases that "are not fair". Sometimes right, always suspicious. Write down why.
6. Reporting only success and not what it cost.

## What to tell your manager

Three lines. "On 240 real questions, version 7 answers 86% correctly, up from 79%. It is worst at multi-order questions (62%). Harmful promises went from 5 to 0 in 240, so the true rate is probably below about 1.3%." Compare that with "the new version feels much better".

```quiz
Q: Your evaluation has scored 100% for a month. What does that mean?
- The product is finished
+ The set is too easy to guide you
- The model is excellent
> Add harder and more recent cases until something fails. A useful set leaves room to improve.

Q: What is the best first step for a new AI feature's evaluation?
- Pick a framework
+ Read real outputs and list what goes wrong
- Write 500 synthetic questions
> Metrics should measure the failures you actually have. You only learn those by looking.

Q: The same version scores 84% on Monday and 88% on Tuesday. A new prompt scores 87%. What do you conclude?
- The new prompt is better than Monday's
+ Nothing yet: the difference is within your own noise
- The new prompt is worse
> Measure how much an unchanged system varies before you interpret small differences.

Q: Your regression set and your capability set should score roughly:
- Both 100%
+ Near 100%, and somewhere around half
- Both about 80%
> One protects what works. The other shows where to go, so it has to contain failures.
```
