---
title: Prompt lab
level: Small
summary: Zero-shot, few-shot, chain of thought, ReAct: build every prompting technique, then measure which one earns its tokens.
teaches: Prompt structure, few-shot, chain of thought, self-consistency, chaining, ReAct, versions, comparison
milestones: The parts that do the work :: Every technique is a small function you can test | The working program :: One command says which prompt wins and what it costs
run: python run.py
---
```play Same question, four ways to ask
look :: Run "Just ask" a few times. Then watch what one extra sentence changes, and what it costs.
select way = Just ask, Fix the format, Think first, Think first and vote :: Way of asking
range question = 1 6 1 1 :: Question
===
from pupil import PROBLEMS, ask, tokens
from reasoning import read_answer
from vote import vote
import view
q, _, right = PROBLEMS[int(question) - 1]
p = q + {"Just ask": "", "Fix the format": '\nEnd with "Answer: <number>".'}.get(way, '\nWork step by step. End with "Answer: <number>".')
if "vote" in way:
    r = vote(lambda s: read_answer(ask(p, s))["answer"], 7, 3); view.message("Seven tries at most", f"{r['answer']} won with {r['share']:.0%} after {r['calls']} calls")
    got, cost = r["answer"], r["calls"] * tokens(p)
else:
    text = ask(p); view.message("The model", text); got, cost = read_answer(text)["answer"], tokens(p) + tokens(text)
view.figures([("Your code reads", got, "good" if got == right else "bad"), ("Right answer", right), ("Tokens", cost)])
```

## Where you meet it

- **Every AI feature** starts as a prompt. Most quality problems are solved here before anybody trains a model.
- **Job interviews**: "How would you improve this prompt?" is a common question. The good answer begins with "How do we measure it?"

## If you join a team that uses it

Look for a folder of prompt files, or a prompt catalogue such as the one in Langfuse. Ask which version is live, who may change it, and which test ran before the last change. If prompts are long strings inside the code and nobody can answer, you have found your first improvement.
