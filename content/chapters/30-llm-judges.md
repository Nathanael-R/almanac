---
title: Models as judges
part: Evaluation
minutes: 12
summary: Automate opinions, then check the judge as carefully as you check the product.
book: 3:136-156
terms: AI as a judge judge bias comparative evaluation limitations scoring
---
Code can check whether a number is right. It cannot check whether an answer is polite, or whether each sentence is [supported by a source](#/c/retrieval-evaluation). A person can, but not ten thousand times a week. So people let a model do it. That works surprisingly well, under one condition: you check the checker first.

After this chapter you can:

- write instructions for a judge that give usable verdicts
- find out whether you can trust a judge, and correct its results if it is imperfect
- compare two versions without the order deciding the winner
- say when a model should not judge itself

You need [the chapter on evaluation](#/c/evaluation).

## A judge is a classifier

A judge is an ordinary model with an unusual task. It receives a question, an answer and a rule, and returns "pass" or "fail". In other words, it sorts things into two boxes. That makes it a [classifier](#/c/machine-learning), and like every classifier it makes mistakes that you can count.

Here is a good one, with a single question to decide:

```text A narrow judge prompt
Decide whether the ANSWER is fully supported by the SOURCES.

Fail if any factual claim is missing from the sources, even if you believe it is true.
Ignore style, length and politeness.

<sources>…</sources>
<answer>…</answer>

First list each claim with the sentence that supports it, or "none".
Then give the verdict: pass or fail.
```

Five things make it work. It has *one* criterion. It says what counts as failure. It says what to *ignore*, because otherwise the style would influence the verdict. It has to look for evidence first and judge afterwards. And there are only two possible results.

## Writing the rubric

The rule that a judge follows is called a **rubric**. Most poor judges have a poor rubric, and most poor rubrics are too vague. Compare the two columns:

| Vague | Usable |
|---|---|
| "Is the answer helpful?" | "Does it answer the question that was asked? Fail if the user would have to ask again" |
| "Is the tone right?" | "Fail if it blames the customer, uses more than one exclamation mark, or makes a joke about the problem" |
| "Rate accuracy 1 to 5" | "List every number and date. Fail if one is not in the source" |

On the left, everybody understands something different. On the right, two strangers would usually come to the same verdict. That is the test for a good rule.

Use a separate judge for each criterion. One judge with five criteria gives you one blurred opinion. Five small ones with a cheap model tell you *which* thing is broken, and often cost less.

And give the judge everything that an expert would need: the question, the sources, and the right answer if you have it. A judge without the sources can only decide whether something *sounds* true, and models are very good at sounding true.

## Known biases

Even with a good rubric, a judge has habits that have nothing to do with quality. They have been observed again and again, and there is something you can do about each:

| Bias | Counter |
|---|---|
| Prefers the first option | Run both orders and compare |
| Prefers longer answers | Say length does not matter, then test it |
| Prefers its own style | Use a different model as judge |
| Lenient to confident writing | Demand a quoted source for each claim |
| Drifts when the model updates | Pin the version, re-check on change |

The second is the one you will meet first. Longer answers look more thorough, so they get better marks. If you then improve your prompt with the help of this judge, your answers get longer and longer. You can test for it: take ten good answers, add two empty sentences to each, and see whether the verdict changes.

## Validate against people

How do you find out whether a judge is any good? You mark about 100 answers yourself, let the judge mark the same ones, and compare.

Do not simply count how often you agree. Suppose 90 of the 100 answers are good. A judge that says "pass" every time, without reading anything, agrees with you 90 times. It is worthless.

**Cohen's kappa** takes this into account. It asks how much of the agreement is *more than luck*. For the lazy judge, the agreement expected by luck is also 90%, so nothing remains, and kappa is 0. If you agree on everything, it is 1. Above roughly 0.6 a judge is usable, above 0.8 it is strong.

```exercise Cohen's kappa
Return kappa for two equal lists of `"pass"` and `"fail"`. Kappa is `(observed - expected) / (1 - expected)`. If `expected` is 1, return 1.0.
=== starter
def kappa(human, judge):
    return 0.0

human = ["pass"] * 9 + ["fail"]
lazy = ["pass"] * 10
print(kappa(human, lazy))
=== check
Always "pass" is worth nothing :: abs(kappa(human, lazy)) < 1e-9
Perfect agreement :: abs(kappa(human, human) - 1) < 1e-9
Partial agreement :: abs(kappa(["pass", "pass", "fail", "fail"], ["pass", "fail", "fail", "fail"]) - 0.5) < 1e-9
=== hint
Observed is the share of equal pairs. Expected is, for each label, the human's share times the judge's share, added up.
=== solution
def kappa(human, judge):
    n = len(human)
    observed = sum(h == j for h, j in zip(human, judge)) / n
    expected = sum((human.count(l) / n) * (judge.count(l) / n) for l in ("pass", "fail"))
    return 1.0 if expected == 1 else (observed - expected) / (1 - expected)

human = ["pass"] * 9 + ["fail"]
lazy = ["pass"] * 10
print(kappa(human, lazy))
```

If kappa is low, first let a second *person* mark the same answers. If two people cannot agree, the rule is not clear, and no model will repair that.

```note contexttrace Deterministic graders, confidence intervals, and judge stability
In **Eval lab**, you layer automated grading with statistical discipline rather than trusting one headline average. `graders.py` handles deterministic checks first (word-boundary matching in `contains_answer` and tolerance checks in `number_close`), leaving subjective rubrics for model judges. `interval.py` (`wilson`, `cases_needed`) computes 95% confidence bounds and required sample sizes before you declare a win, while `report.py` (`by_tag`, `changed`) and `gatekeeper.py` (`judge`) catch per-slice regressions. When a single judge call is noisy, **Prompt lab**'s `vote.py` (`vote`) aggregates repeated judgements by majority with early stopping.
```

## Build a judge in six steps

From here on it is craft. This order has proved itself:

1. **Mark first.** 100 answers, pass or fail, with one sentence of reason. Do this *before* you write the instructions.
2. **Divide them.** 20 as examples for the instructions, 40 for improving, and 40 that you touch only once, at the end.
3. **Write the rule** as if for a new colleague. Your own reasons from step 1 are the best material.
4. **Read every disagreement.** Quite often the judge is right, and you were careless. Correct your marks as well as the instructions.
5. **Measure once** on the last 40.
6. **Fix the version** of the model and the instructions. If either changes, repeat step 5.

When you measure, look at the two kinds of mistake separately. How many of the real failures did the judge catch? And how many good answers did it reject? The program compares two judges on 100 answers, 20 of which are bad. Which would you hire?

```python run Two error rates say more than agreement
def report(human, judge):
    fails = [j for h, j in zip(human, judge) if h == "F"]
    passes = [j for h, j in zip(human, judge) if h == "P"]
    caught = fails.count("F") / len(fails)
    alarms = passes.count("F") / len(passes)
    return caught, alarms
human = "P" * 80 + "F" * 20
judges = {"lenient": "P" * 79 + "F" + "P" * 11 + "F" * 9, "strict": "P" * 66 + "F" * 14 + "P" * 2 + "F" * 18}
for name, j in judges.items():
    caught, alarms = report(human, j)
    agree = sum(a == b for a, b in zip(human, j)) / 100
    print(f"{name:8s} agreement {agree:.0%}   real failures caught {caught:.0%}   good ones flagged {alarms:.0%}")
```

The lenient judge agrees with the people more often, 88% against 84%. But it catches only 45% of the failures. More than half get past it. If you want to find faults, take the strict one, although its agreement is worse. A single number would have led you to the wrong choice.

## Correct the score of an imperfect judge

You hired the strict judge. It catches 90% of the failures, and rejects 17.5% of the good answers. Now it reports: "25% of all answers are bad." Is that true?

No, because some of those are good answers that it rejected by mistake. Since you know how often it is wrong, you can calculate backwards. Before you run it, guess: how many are really bad if the judge reports 17.5%?

```python run What is the real failure rate?
def true_rate(reported, caught, alarms):
    return min(1, max(0, (reported - alarms) / (caught - alarms)))
for reported in (0.175, 0.25, 0.32, 0.50):
    print(f"judge says {reported:.1%} fail -> really about {true_rate(reported, 0.90, 0.175):.1%}")
```

None at all. At 17.5% everything can be false alarm. And of the reported 25%, only about 10% are real. So never show anybody the raw result of a judge without knowing its two error rates. A small caution: this is an estimate, and it is only as good as your measurement of those two rates.

## Pairs or scores

So far the judge has looked at one answer at a time. You can also show it two and ask which is better. For people and for models alike, this is easier than giving a mark, and the verdicts are steadier.

But the two ways answer different questions:

- **Pairs** are for choosing: is version B better than version A?
- **Pass or fail** is for watching: is the product good enough, and does it stay that way?

You cannot replace the second by the first. B can win every comparison, and still be so poor that you must not release it. Both were bad, and B a little less so.

## Comparing two versions with pairs

If you compare pairs, remember the first bias in the table: many judges prefer what they read first. The program simulates such a judge. It really likes B a little better, but it also has a weakness for the first place. First, A is always shown first. Then each pair is shown in both orders, and only a verdict that stays the same counts. Who wins in each case?

```python run Remove the position effect
import random
random.seed(8)
def judge(first, second):              # really prefers B a little, but also likes whatever comes first
    p_first = 0.5 + 0.18 + (0.10 if first == "B" else -0.10)
    return first if random.random() < p_first else second
n = 400
one_order = sum(judge("A", "B") == "A" for _ in range(n)) / n
wins = {"A": 0, "B": 0, "tie": 0}
for _ in range(n):
    x, y = judge("A", "B"), judge("B", "A")
    wins[x if x == y else "tie"] += 1
print(f"A always shown first: A wins {one_order:.0%}")
print("both orders:", wins)
```

With a fixed order, A wins 56% of the time. You would have released the worse version. With both orders, B wins 128 times and A only 40 times.

Look at the 232 ties as well. In more than half of the cases the judge changed its mind when the order changed. That is not a fault of the method. It is information: the two versions are often about equally good.

So hide which is which, show both orders, and allow a tie.

## Judges for agents

For an [agent](#/c/agent-loop), the last message is only a small part of the story. It can say "Done, I have refunded the money", and nothing has happened. So the judge has to see what the agent did: the goal, the actions with their results in short form, and the final message.

Then ask something precise: "Does it claim to have done something for which there is no successful tool call?" This single question finds the worst failures of agents.

And notice that you may not need a model for it. If your records are tidy, a few lines of code can compare the claims with the calls. Always check this first.

## Can a model judge itself?

It would be convenient. But a model is kind to its own style. And it has the same gaps as a judge that it had as a writer: if it did not know a fact while writing, it does not know it now.

There are two ways out. Use a *different* model as judge. Or give the same model something that it did not have while writing: the sources, the result of a test, a calculator. With new information, even the same model becomes a useful critic. Without it, "Please check your answer again" mostly produces the same answer with more confidence.

## Judge in production

A judge is also useful after the release. Let it look at a sample of the real answers, *after* they have been sent. Then nobody waits for it, and you see within hours if the quality falls.

If the judge must stop bad answers *before* they are shown, it has another job. It is then a **guardrail**. It must be fast, and every false alarm hits a real person who gets no answer. A judge that is good enough for a report may not be good enough for this.

```note production Frontier LLM judges vs distilled classifiers
Frontier models (Claude Sonnet, GPT-4o, Gemini Pro) make fast-to-build offline judges, but scoring 100k live traces a day can easily rival your main inference bill. Most production teams use frontier judges for release gates and a 1–5% live audit sample, then distil high-volume checks (faithfulness, PII leakage, refusal) into small open models or fine-tuned DeBERTa/ModernBERT classifiers that run in under 20 ms at a tenth of the cost.
```

One danger remains. If you improve your prompt against the same judge for months, it learns to please the judge, and not your customers:

```note pitfall Teaching to the judge
Optimise a prompt against a judge for long enough and it will learn to please the judge. Keep reading real outputs yourself, every week.
```

## What to remember

- A judge is a classifier. Mark 100 answers yourself, and compare before you trust it.
- One judge, one criterion, two results, evidence before verdict.
- Look at both error rates. High agreement can hide a judge that misses most failures.
- For comparing versions, show both orders and allow ties.
- A model that judges itself needs something new to look at.

An answer can now be judged. An agent takes many steps, and a product has real users. [The next chapter](#/c/agents-and-experiments) is about both. To build a judge, take [the eval lab](#/b/eval-lab).

```quiz
Q: A judge agrees with your labels 92% of the time, and 92% of outputs pass. How good is it?
- Very good
+ Possibly useless, check kappa and the failures it missed
- 92% good
> Saying "pass" every time would score the same.

Q: How do you detect position bias in a pairwise judge?
+ Swap the order and see whether the verdict changes
- Ask it whether it is biased
- Use longer answers
> If the winner changes when the order does, the judge is responding to position. Count such cases as ties.

Q: Judge X agrees with experts 88% and catches 45% of real failures. Judge Y agrees 84% and catches 90%. Which one guards your releases?
- X, the higher agreement
+ Y, because it finds the failures
- Neither can be used
> Most outputs pass, so agreement is dominated by the easy cases. Look at the caught failures and the false alarms separately.

Q: Why should a judge see the source documents?
+ Otherwise it can only judge whether the answer sounds true
- To make the prompt longer
- So that it can rewrite the answer
> Faithfulness is a relation between answer and sources. Without the sources there is nothing to compare.
```
