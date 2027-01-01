---
title: Prompt lab
level: Small
summary: Everybody has an opinion about good prompts. Here you build the main techniques one by one, as small functions, and then let them compete to see which are worth their price.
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

## What you will build

You build a small laboratory for prompts. A [[prompt]] is the text you send to a language model. You try out the best-known techniques. And you write a program that asks the same questions with each prompt, counts the right answers, and tells you which one to use.

The model is a stand-in, `pupil.py`. It reacts to prompts in the way studies describe for real models, for example by calculating better when it may write down the steps. That makes every result repeatable, and free.

## Before you start

You need functions, lists and dictionaries. It helps to have done **Chat client**, but it is not required. Regular expressions appear in several lessons, and each new pattern is explained.

## How the lessons connect

1. **Write one good prompt.** Give it clear parts (lesson 1) and fitting examples (lesson 2).
2. **Get better answers to hard questions.** Let the model think first (lesson 3), and ask several times (lesson 4).
3. **Split up big jobs.** One step after another with checks (lesson 5), or with tools (lesson 6).
4. **Work like an engineer.** Give prompts versions (lesson 7), let them compete (lesson 8), and stop bad ones before they reach users (lesson 9).

## Why this matters at work

Nearly every AI feature begins as a prompt, and better instructions often bring more than a more expensive model. In interviews, a common question is "how would you improve this prompt?" A strong answer starts with measuring: collect test cases, change one thing, and compare.

In a new team, ask: which version of the prompt is running now, who may change it, and what was tested before the last change? If nobody knows, you have found your first useful project.

## In production

Teams keep prompts in Git next to the code, or in tools such as Langfuse and Braintrust. In Git, every change is reviewed. In a tool, colleagues who do not program can work on the texts too.

What goes wrong most often:

- **An expensive technique is used everywhere.** Five calls for each question bring 2% more right answers and cost five times as much.
- **Something that changes stands at the top.** A date in the first line prevents **prompt caching**, and the whole prompt is paid for in full each time.
- **A prompt is judged by three examples.** One embarrassing case is fixed, and twenty others get worse without anybody noticing.
