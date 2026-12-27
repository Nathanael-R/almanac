---
title: An evaluation lab
level: Medium
summary: "Is the new prompt actually better?" deserves a real answer, not a gut feeling. Build an evaluation harness that runs test cases, grades outputs, computes confidence intervals, and blocks regressions automatically.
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

## Where you see this in real products

Automated evaluation is the sharpest dividing line between a clever weekend prototype and an AI feature a company can iterate on safely:

- **Every prompt, model, or retrieval change.** Serious teams run an eval suite before switching models, tweaking a system prompt, or changing how documents are chunked, catching silent quality drops before users ever see them.
- **Dedicated evaluation platforms.** Tools like Braintrust, Langfuse, LangSmith, promptfoo, and provider eval consoles all give you nicer dashboards over the exact mechanics you build here: datasets, deterministic and model-based graders, slice breakdowns, and pass/fail release gates.

## What to look for on an engineering team

When a team shows you a shiny "92% accuracy" chart, ask to inspect the **dataset itself** before trusting the number. How many cases are in it, where did they come from (real production logs or synthetic guesses?), and when was a fresh failure last added? A 30-case test set has a wide confidence interval, and an aggregate score can easily hide a 40% failure rate on one critical slice like billing questions or multi-hop queries. Spending a single hour reading ten actual failed outputs will teach you more about the product's real quality than a week of meetings.

## Production stack, trade-offs, and what blows up

The pure-Python runner and Wilson-interval gate you build here are the exact CI loop behind reliable AI products; in production, teams wire suites into `GitHub Actions` using `promptfoo`, `Braintrust`, `Langfuse`, `Inspect AI`, or `pytest` with LLM-as-a-judge rubrics. The trade-off is speed versus signal: deterministic assertions run on every pull request in seconds for free, while model-graded evals catch open-ended faithfulness bugs at the cost of API spend and judge variance.

- **Shipping an LLM-as-a-judge grader without human calibration:** a lenient or biased judge rubber-stamps hallucinated answers, turning the CI gate into false confidence while production quality slides.
- **Evaluating only on a small, stale, or synthetic dataset:** wide confidence intervals mask 10-point regressions, and fixed examples miss new user failure modes until customers complain.
- **Running flaky evals once with no variance check or budget cap:** noisy single runs train engineers to ignore red builds, while unbounded nightly frontier-model sweeps rack up four-figure API bills.
