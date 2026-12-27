---
title: Let a model grade, then grade the model
stage: Prove it works
file: judge.py
node: evaluate
gives: You know how far you can trust an automatic grade
prod: Production teams run LLM judges continuously over sampled live traffic to spot quality regressions early, and re-measure human-versus-judge agreement every time they update the judge prompt or swap the underlying model.
deep: llm-judges#A judge is a classifier | llm-judges#Validate against people | llm-judges#Known biases | machine-learning#Metrics match costs
---
String matching works great for exact facts like `25 days` or `$1,500`, but it falls flat the moment phrasing changes: plain code cannot tell that "Your manager has to agree" means the same thing as "requires manager approval." A human reviewer spots that immediately, yet nobody has hours to grade 2,000 answers after every prompt tweak.

The standard solution is an [[llm-judge|LLM judge]]: a second model asked to grade each answer against a rubric. Because judges make mistakes too, you have to grade the judge first against a human-labeled sample. Plain accuracy can fool you (if 90% of answers pass, a lazy judge that always says "pass" scores 90% while catching zero bugs), so we measure both failure recall (`caught`) and Cohen's `kappa`.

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

```build
=== task
Compare the judge with people on the same answers (True = good). Return `agreement`, `caught` (share of really bad answers that the judge failed) and `kappa` = (agreement − chance) / (1 − chance).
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

```work Amara, data
"We use the same model to answer and to judge. Any problem?"
- "No, it knows its own answers best." >> That is the problem. Models tend to prefer their own style: [[self-preference]].
+ "Risky. I'd check it against 50 answers graded by people, and try a different model as judge." >> The human grades are what make the number believable.
- "Judges are useless anyway." >> A checked judge is what lets you test every change overnight.
```
