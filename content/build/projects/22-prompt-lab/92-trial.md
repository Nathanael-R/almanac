---
title: The cheapest prompt that is good enough
stage: The working program
file: trial.py
gives: A decision between prompts, with numbers behind it
prod: Hosted prompt platforms package this exact loop as "experiments" or "playground comparisons". The runner itself is only a few dozen lines: the real moat is the curated set of test cases you build from your own users' failures.
deep: prompting#Improve with evidence | evaluation
---
Suppose your team has four competing prompt drafts: a bare question, a crisp formatting rule, a step-by-step instruction, and a dramatic paragraph begging the model to *"take a deep breath and be a world-class expert"*. Eyeballing two outputs and declaring a winner by gut feel is how verbose, expensive prompts sneak into production without actually beating simpler ones.

Running every variant across the same test cases (multiple times per case to smooth out sampling luck) replaces taste with numbers. Crucially, you must count **both** prompt and reply tokens (step-by-step replies are longer!) and allow a small tie margin: if two prompts score within a few percent of each other, pick the cheaper one every time.

```build
=== task
`trial` asks every question in `cases`, a list of `(question, right answer)`, `runs` times with seeds 0, 1, …. A variant is a name and a text that is added after the question. Return one row for each: `{"name", "right", "tokens"}`, the share of right answers and the average tokens of prompt plus reply. `choose` takes every row within `margin` of the best share and returns the **cheapest** of them.
=== starter
from pupil import PROBLEMS, tokens
from reasoning import read_answer

FORM = 'End with "Answer: <number>".'
VARIANTS = {"plain": "", "form": FORM, "think": f"Work step by step. {FORM}", "long": f"You are the best mathematician in the world. This is very important for my career. Take a deep breath, be careful and check everything twice. Work step by step. {FORM}"}
CASES = [(q, right) for q, _, right in PROBLEMS]

def trial(variants: dict[str, str], cases: list, ask, runs: int = 5) -> list[dict]:
    rows = []
    for name, tail in variants.items():
        right = used = 0
        for question, answer in cases:
            prompt = f"{question}\n{tail}" if tail else question
            for seed in range(runs):
                reply = ask(prompt, seed)
                right += read_answer(reply)["answer"] == answer
                used += tokens(prompt)
        total = len(cases) * runs
        rows.append({"name": name, "right": right / total, "tokens": used / total})
    return rows

def choose(rows: list[dict], margin: float = 0.05) -> dict:
    best = max(r["right"] for r in rows)
    close = [r for r in rows if r["right"] >= best - margin]
    return max(rows, key=lambda r: r["right"])
=== lines
tokens(prompt) :: Output is the expensive half. "Think step by step" looks nearly free if you only count what you send.
max(rows, key=lambda r: r["right"]) :: Picks the best by a hair. With 12 answers per variant, a difference of 2% is luck.
=== check
Counts right answers :: trial({"sure": "x"}, [("a", 1), ("b", 2)], lambda p, s: "Answer: 1", 2)[0]["right"] == 0.5
Counts both directions :: trial({"v": ""}, [("a" * 40, 1)], lambda p, s: "b" * 80, 1)[0]["tokens"] == 30
Takes the cheap one when it is close :: choose([{"name": "long", "right": .92, "tokens": 400}, {"name": "short", "right": .90, "tokens": 90}], .03)["name"] == "short"
Pays when it matters :: choose([{"name": "long", "right": .92, "tokens": 400}, {"name": "short", "right": .6, "tokens": 90}], .03)["name"] == "long"
Thinking wins on sums :: choose(trial(VARIANTS, CASES, ask, 10))["name"] == "think"
=== helpers
from pupil import ask
=== hint
`close = [r for r in rows if r["right"] >= best - margin]`
=== solution
from pupil import PROBLEMS, tokens
from reasoning import read_answer

FORM = 'End with "Answer: <number>".'
VARIANTS = {"plain": "", "form": FORM, "think": f"Work step by step. {FORM}", "long": f"You are the best mathematician in the world. This is very important for my career. Take a deep breath, be careful and check everything twice. Work step by step. {FORM}"}
CASES = [(q, right) for q, _, right in PROBLEMS]

def trial(variants: dict[str, str], cases: list, ask, runs: int = 5) -> list[dict]:
    rows = []
    for name, tail in variants.items():
        right = used = 0
        for question, answer in cases:
            prompt = f"{question}\n{tail}" if tail else question
            for seed in range(runs):
                reply = ask(prompt, seed)
                right += read_answer(reply)["answer"] == answer
                used += tokens(prompt) + tokens(reply)
        total = len(cases) * runs
        rows.append({"name": name, "right": right / total, "tokens": used / total})
    return rows

def choose(rows: list[dict], margin: float = 0.05) -> dict:
    best = max(r["right"] for r in rows)
    close = [r for r in rows if r["right"] >= best - margin]
    return min(close, key=lambda r: r["tokens"])
```

```play Let them compete
look :: Flattery and drama cost tokens on every call. Do they earn them? With 2 runs, reload the idea of luck.
range runs = 2 30 2 10 :: Tries for each question
===
import view
from pupil import ask
from trial import trial, choose, VARIANTS, CASES
rows = trial(VARIANTS, CASES, ask, int(runs)); win = choose(rows)["name"]
view.bars([(r["name"], r["right"], f"{r['right']:.0%}, {r['tokens']:.0f} tokens", "good" if r["name"] == win else "") for r in rows], "Right answers")
view.say(f"Take “{win}”. Its text: {VARIANTS[win] or '(nothing added)'}", "good")
```
