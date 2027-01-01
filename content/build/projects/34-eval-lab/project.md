---
title: An evaluation lab
level: Medium
summary: "Is the new version better?" deserves more than a feeling. You build a tool that runs test cases, grades the answers, says how sure you may be, and stops a bad release.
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

## What you will build

An evaluation, or [[eval]] for short, is an exam for an AI system. It gets questions with known answers, and the result is a number. You build the whole examination: the questions, the marking, the statistics, and the decision about who passes.

Two versions of a small question-answering assistant take part, A and B, together with a third one that crashes sometimes. They are in `questions.py`.

## Before you start

You need functions, dictionaries and lists. Regular expressions appear once, and are explained there. Lesson 3 contains a formula. You do not have to derive it, only to understand what it says.

## How the lessons connect

1. **Get results.** Run all questions, even if some crash (lesson 1), and decide what counts as right (lesson 2).
2. **Do not fool yourself.** Find out how much is luck (lesson 3), and whether a model that grades other models can be trusted (lesson 4).
3. **Look closer.** Find the group that suffers behind a good average (lesson 5).
4. **Make it part of daily work.** Let others add questions (lesson 6), set rules for a release (lesson 7), and run it automatically (lesson 8).

## Why this matters at work

This is what separates a demo from a product. With an evaluation, a team can change the prompt, the model or the search every day and know what happened. Without one, every change is a risk, and in the end nobody dares to touch anything.

If somebody shows you "92% accuracy", ask to see the questions. How many are there? Do they come from real users? When was the last one added? One hour spent reading wrong answers tells you more than most meetings.

## In production

Tools such as promptfoo, Braintrust, Langfuse and Inspect offer the same steps with a nicer surface. Simple checks written in code cost nothing and run at every change. Grading by a model costs money, but it can also judge open answers.

What goes wrong most often:

- **A model is the judge, and nobody has checked it.** It approves nearly everything, and the number looks wonderful.
- **Too few questions, or old ones.** The test is green while customers complain about something it never asks.
- **A test that is sometimes red for no reason.** After a week, nobody looks at it any more.
