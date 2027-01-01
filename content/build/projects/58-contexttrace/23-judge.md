---
title: Let a model grade, then grade the model
stage: Prove it works
file: judge.py
node: evaluate
gives: You know how far you can trust an automatic grade
prod: Teams let a judge score a sample of real traffic so they notice when quality drops. If you change the judge's prompt or its model, compare it with human scores again before you trust it.
deep: llm-judges#A judge is a classifier | llm-judges#Validate against people | llm-judges#Known biases | machine-learning#Metrics match costs
---
The source says: "Requires manager approval." The answer says: "Your manager has to agree." A person sees at once that this is right. Your comparison of texts does not. And nobody has time to read 2,000 answers after every change.

So let a second model grade the answers. This is called an [[llm-judge]]. But the judge is a model too, and makes mistakes. Before you believe its grades, you have to test **it**: people grade a sample, the judge grades the same one, and you compare.

## Agreement alone deceives

Suppose 9 of 10 answers are good. A lazy judge simply says "good" every time:

```python
people = [True] * 9 + [False]
judge = [True] * 10
same = sum(p == j for p, j in zip(people, judge)) / 10
bad = [j for p, j in zip(people, judge) if not p]
print("agreement:", same)
print("bad answers caught:", sum(not j for j in bad), "of", len(bad))
```

```output
agreement: 0.9
bad answers caught: 0 of 1
```

It agrees with people in 90% of the cases, and has not found a single bad answer. But finding them is the only thing it is there for. So the first question must always be: how many of the bad ones does it catch?

## Subtract the luck

A second number, Cohen's **kappa**, asks how much better the judge is than pure chance. If people say "good" in 90% of cases and the judge in 100%, how often would they agree by accident?

```python
p, j = 0.9, 1.0
chance = p * j + (1 - p) * (1 - j)
print("by chance:", chance)
for same in [0.9, 0.95, 1.0]:
    print("agreement", same, "-> kappa", round((same - chance) / (1 - chance), 2))
```

```output
by chance: 0.9
agreement 0.9 -> kappa 0.0
agreement 0.95 -> kappa 0.5
agreement 1.0 -> kappa 1.0
```

- 0 means no better than guessing.
- Above 0.6 is usable, and above 0.8 is strong.

Two **people** often reach only 0.6 to 0.8 with each other. If they disagree a lot, the instructions for grading are unclear, and no model can fix that.

```predict
Q: You use the same model to write the answers and to judge them. What is the danger?
- None, it knows its own answers best >> That is exactly the problem.
+ It tends to like its own style >> This is called self-preference. Use a different model as a judge, and compare it with the grades of people.
- It costs twice as much >> Judging costs something with any model.
```

```build
=== task
`agreement(people, judge)` returns the same number three times. Calculate each one properly (True means "good"):

1. `caught`: the share of the really bad answers that the judge also called bad. If there are none, 1.0.
2. `kappa`: `(agreement - chance) / (1 - chance)`. If `chance` is 1, return 1.0.
=== starter
def agreement(people: list[bool], judge: list[bool]) -> dict[str, float]:
    n = len(people)
    same = sum(p == j for p, j in zip(people, judge)) / n
    return {"agreement": same, "caught": same, "kappa": same}
=== lines
same = :: Simple agreement flatters. If 90% of answers are good, a judge that always says "good" agrees 90% of the time.
"caught": same :: The bad answers are what you built the judge for. The share it finds is its **recall** on failures. Ask for this number whenever someone says "our judge is 95% accurate".
"kappa": same :: **Cohen's kappa** removes what luck would give. 0 is no better than guessing, above 0.6 is often called usable, above 0.8 is strong. Two people grading the same answers often reach only 0.6 to 0.8. If they disagree, your instructions are unclear, and no model will fix that.
=== check
Perfect agreement :: agreement([True, False], [True, False]) == {"agreement": 1.0, "caught": 1.0, "kappa": 1.0}
Always yes catches nothing :: agreement([True] * 9 + [False], [True] * 10)["caught"] == 0
Always yes has kappa 0 :: abs(agreement([True] * 9 + [False], [True] * 10)["kappa"]) < 1e-9 :: Chance = both say yes by luck + both say no by luck: `p*j + (1-p)*(1-j)`.
A mixed case :: abs(agreement([True, True, False, False], [True, False, False, False])["kappa"] - 0.5) < 1e-9
No bad answers does not crash :: agreement([True, True], [True, True])["caught"] == 1.0
=== hint
`p = sum(people) / n`, `j = sum(judge) / n`. If chance is 1, return a kappa of 1.0.
=== solution
def agreement(people: list[bool], judge: list[bool]) -> dict[str, float]:
    n = len(people)
    same = sum(p == j for p, j in zip(people, judge)) / n
    bad = [j for p, j in zip(people, judge) if not p]
    caught = sum(not j for j in bad) / len(bad) if bad else 1.0
    p, j = sum(people) / n, sum(judge) / n
    chance = p * j + (1 - p) * (1 - j)
    kappa = (same - chance) / (1 - chance) if chance < 1 else 1.0
    return {"agreement": same, "caught": caught, "kappa": kappa}
```

## What you have now

A judge you know: what it finds, and what it misses. If you change its instructions or its model, repeat this test. The sixth stage is finished, and you can now prove how good your system is.

In the next stage, real people use it. Then questions of a different kind come up. The first: "Why did that take six seconds?"

```play A judge that says yes to everything
look :: Plain agreement flatters a lazy judge. Compare it with kappa.
select judge = always says pass, fairly careful :: The judge
pick good = 90:90%, 50:50%, 98:98% :: Answers that are really good
===
from judge import agreement
import view
n = 200
people = [i < n * good // 100 for i in range(n)]
grades = [True] * n if judge == "always says pass" else [(p if i % 9 else not p) for i, p in enumerate(people)]
r = agreement(people, grades)
view.figures([("Agreement", f"{r['agreement']:.0%}"), ("Kappa", f"{r['kappa']:.2f}", "good" if r["kappa"] > .6 else "bad"), ("Bad answers it caught", f"{r['caught']:.0%}", "good" if r["caught"] > .7 else "bad")])
view.say("A high agreement, and it never catches anything." if judge == "always says pass" else "Now move the first slider to 98 and watch kappa: when bad answers are rare, a few mistakes weigh a lot.")
```

```work Amara, data
"We use the same model to answer and to judge. Any problem?"
- "No, it knows its own answers best." >> That is the problem. Models tend to prefer their own style: [[self-preference]].
+ "Risky. I'd check it against 50 answers graded by people, and try a different model as judge." >> The human grades are what make the number believable.
- "Judges are useless anyway." >> A checked judge is what lets you test every change overnight.
```
