---
title: Compare prompts: accuracy against cost
stage: The working program
file: trial.py
gives: A decision between prompts, with numbers behind it
prod: Prompt tools sell this as "experiments" or "playground comparisons". The code for it is short. The hard part is collecting good test cases, and the best ones come from things that went wrong for your own users.
deep: prompting#Improve with evidence | evaluation
---
Four colleagues have four prompts. One is short, one asks for the steps, and one begs the model to take a deep breath because this is very important. Everybody has tried theirs twice and is convinced. You settle it with a test.

## A fair competition

- **The same questions for everybody**, with known answers.
- **Several tries for each question.** The model draws lots, so a single try can be good or bad luck.
- **Count the tokens too.** Tokens are the price, and both directions count: what you send, and what comes back.

The second point is easily forgotten. "Think step by step" is only four words long, but the answer to it is not:

```python
from pupil import PROBLEMS, ask, tokens

question = PROBLEMS[0][0]
for tail in ['End with "Answer: <number>".', 'Work step by step. End with "Answer: <number>".']:
    prompt = f"{question}\n{tail}"
    print(tokens(prompt), "sent,", tokens(ask(prompt)), "received")
```

```output
24 sent, 2 received
29 sent, 8 received
```

With real providers, received tokens cost several times as much as sent ones.

## Who wins?

Not simply the one with the most right answers. If one prompt has 92% and another 90%, the difference may be luck. If the second costs a quarter, take that one. So:

1. Find the best share.
2. Keep all rows that are close to it, within a **margin**.
3. Of those, take the cheapest.

`max` and `min` accept a `key`, a function that says what to compare:

```python
rows = [{"name": "tall", "size": 9}, {"name": "small", "size": 2}]
print(min(rows, key=lambda r: r["size"])["name"])
print(max(r["size"] for r in rows))
```

```output
small
9
```

```predict
Q: Prompt A has 92% right with 400 tokens, and prompt B has 60% right with 90 tokens. The margin is 5%. Which one is chosen?
+ A >> B is far away from the best share, so it is not even considered. Being cheap does not help if the answers are wrong.
- B, it is much cheaper >> The price only decides between prompts that are about equally good.
- Neither >> There is always a best share, so at least one prompt is within the margin.
```

```build
=== task
Two things are wrong:

1. In `trial`, count the tokens of the reply as well.
2. `choose` returns the prompt with the best share. Return the **cheapest** row in `close` instead.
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

## What you have now

A decision that nobody has to argue about. In the experiment you can see how little flattery and drama achieve. The test cases are the valuable part. The best ones come from things that went wrong for real users.

This comparison should not depend on somebody remembering to run it. The last lesson turns it into a command that can stop a bad prompt.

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
