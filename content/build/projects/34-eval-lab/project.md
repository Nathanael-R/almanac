---
title: An evaluation lab
level: Medium
summary: "Is the new prompt better?" needs an answer that is not a feeling. Build the tool that runs a test set, grades it, and tells you how sure you may be.
teaches: Test sets, graders, confidence intervals, slices, flakiness
milestones: The parts that do the work :: You can grade a version and trust the number | The working program :: It blocks a bad release by itself
run: python run.py
brief: eval-platform
---
```play Compare two assistants
select version = A, B :: Assistant
===
from runner import run_cases
from graders import contains_answer
from interval import wilson
from report import by_tag
from questions import CASES, version_a, version_b
import view
res = run_cases(CASES, version_a if version == "A" else version_b, contains_answer)
ok = sum(r["passed"] for r in res); lo, hi = wilson(ok, len(res))
view.figures([("Passed", f"{ok:.0f} of {len(res)}"), ("True rate, probably", f"{lo:.0%} to {hi:.0%}")])
view.bars([(t, s["rate"], f"{s['rate']:.0%} of {s['n']}", "good" if s["rate"] > .9 else "bad") for t, s in by_tag(res).items()], "By kind of question")
```

## Where you meet it

- **Before every change** of prompt, model or data, in teams that do this seriously. It is the clearest difference between a demo and a product.
- **As a product**: Braintrust, Langfuse, LangSmith, promptfoo, and the consoles of model providers. They all contain the parts you build here.

## If you join a team that uses it

Ask to see the test set, not the score. How many cases? Where do they come from? When was the last one added? Then read ten failures. In most teams this takes an hour and makes you the person who knows most about quality.
