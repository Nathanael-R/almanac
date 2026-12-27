---
title: Prompt lab
level: Small
summary: Zero-shot, few-shot, chain of thought, self-consistency, and ReAct: implement every major prompting pattern as clean, testable code, then benchmark which ones actually earn their extra tokens.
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

## Where you see this in real products

Prompt engineering sounds informal until you see how much production leverage lives in how a task is framed, decomposed, and verified:

- **The first line of quality work.** Nearly every AI feature begins life as a prompt, and teams routinely get 20-point accuracy gains by tightening instructions, adding well-chosen few-shot examples, or splitting one overloaded prompt into two focused steps long before fine-tuning becomes worthwhile.
- **Cost-versus-accuracy trade-offs.** Techniques like chain-of-thought reasoning or majority voting can lift reliability on tricky tasks, yet they multiply output tokens and latency. Measuring both accuracy and token cost side by side tells you when a fancier pattern actually pays for itself.
- **Engineering interviews and design reviews.** "How would you improve a flaky prompt?" is one of the most common AI engineering questions. The strongest answer always starts with measurement: lock down a repeatable test set first, then change one variable at a time.

## What to look for on an engineering team

Look for where prompts live, ideally in versioned template files or a prompt registry like Langfuse or Braintrust rather than buried as multi-line string literals scattered across application code. Ask three simple questions: *which prompt version is running in production right now, who can edit it, and what evaluation suite ran before the last change shipped?* If nobody can answer those three questions, bringing prompts under version control and automated comparison is one of the highest-impact improvements you can make in your first week.

## Production stack, trade-offs, and what blows up

The pure-Python prompt functions and CLI comparator you build here capture the heart of disciplined iteration; in production, teams version prompts alongside code or in registries like `Langfuse`, `Braintrust`, or `PromptLayer`, compose multi-step chains in `LangGraph` or plain typed functions, and optimize instructions systematically with `DSPy`. The trade-off is agility versus governance: editing prompts in an external UI lets product teams ship copy tweaks without deploys, whereas keeping prompts in Git guarantees code review, atomic schema lockstep, and clean rollbacks.

- **Stacking self-consistency voting or long chain-of-thought on hot paths:** multiplying calls by 5–7x for a 2% accuracy gain explodes p99 latency and blows past monthly token budgets.
- **Injecting dynamic user data or timestamps at the top of the prompt:** breaking the static prefix invalidates provider prompt caching, erasing 50–90% cost savings on long few-shot templates.
- **Optimizing a prompt by eyeballing three cherry-picked examples:** fixing one embarrassing bug silently regresses twenty working cases that nobody re-checked, creating whack-a-mole quality drift.
