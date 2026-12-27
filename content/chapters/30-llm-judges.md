---
title: Models as judges
part: Evaluation
minutes: 20
summary: Automate opinions, then check the judge as carefully as you check the product.
book: 3:136-156
terms: AI as a judge judge bias comparative evaluation limitations scoring
---
## A judge is a classifier

Give a model the input, the output and a clear rule, and ask for a verdict. It scales to thousands of cases. It also has opinions, moods and blind spots, so test it before you trust it.

```text A narrow judge prompt
Decide whether the ANSWER is fully supported by the SOURCES.

Fail if any factual claim is missing from the sources, even if you believe it is true.
Ignore style, length and politeness.

<sources>…</sources>
<answer>…</answer>

First list each claim with the sentence that supports it, or "none".
Then give the verdict: pass or fail.
```

What makes it work: one criterion, a definition of failure, what to ignore, reasoning before the verdict, and two outcomes.

## Known biases

| Bias | Counter |
|---|---|
| Prefers the first option | Run both orders and compare |
| Prefers longer answers | Say length does not matter, then test it |
| Prefers its own style | Use a different model as judge |
| Lenient to confident writing | Demand a quoted source for each claim |
| Drifts when the model updates | Pin the version, re-check on change |

## Validate against people

Label about 100 outputs by hand and measure agreement. Raw agreement misleads: if 90% of outputs pass, a judge that always says "pass" scores 90%. Cohen's kappa removes the agreement you would get by luck.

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

Roughly, above 0.6 is usable and above 0.8 is strong. Also look at the two errors separately: a judge that misses real failures is usually worse than one that raises false alarms. If two people cannot agree with each other, the rule is unclear, and no judge will fix that.

```note contexttrace Deterministic graders, confidence intervals, and judge stability
In **Eval lab**, you layer automated grading with statistical discipline rather than trusting one headline average. `graders.py` handles deterministic checks first (word-boundary matching in `contains_answer` and tolerance checks in `number_close`), leaving subjective rubrics for model judges. `interval.py` (`wilson`, `cases_needed`) computes 95% confidence bounds and required sample sizes before you declare a win, while `report.py` (`by_tag`, `changed`) and `gatekeeper.py` (`judge`) catch per-slice regressions. When a single judge call is noisy, **Prompt lab**'s `vote.py` (`vote`) aggregates repeated judgements by majority with early stopping.
```

## Pairs or scores

"Which is better, A or B?" is easier and more consistent than "score A from 1 to 5". Use pairs to choose between versions. Use pass or fail to track quality over time, because a pairwise win does not tell you whether either answer was acceptable.

## Judge in production

Run judges on a sample of live traffic after the answer is sent, so nobody waits. If a judge must block bad answers before they are shown, it is a guardrail: it needs to be fast, and its false alarms become your users' problem.

```note production Frontier LLM judges vs distilled classifiers
Frontier models (Claude Sonnet, GPT-4o, Gemini Pro) make fast-to-build offline judges, but scoring 100k live traces a day can easily rival your main inference bill. Most production teams use frontier judges for release gates and a 1–5% live audit sample, then distil high-volume checks (faithfulness, PII leakage, refusal) into small open models or fine-tuned DeBERTa/ModernBERT classifiers that run in under 20 ms at a tenth of the cost.
```

```note pitfall Teaching to the judge
Optimise a prompt against a judge for long enough and it will learn to please the judge. Keep reading real outputs yourself, every week.
```

## Build a judge in six steps

1. **Label first.** 100 outputs, pass or fail, with one sentence why. Do it yourself or with the expert, before writing a judge prompt.
2. **Split.** 20 as material for the prompt, 40 to improve it, 40 that you touch once at the end.
3. **Write the rule** as you would for a new colleague, using your own reasons from step 1.
4. **Run and read the disagreements.** Half the time the judge is right and your label was careless. Fix labels *and* prompt.
5. **Measure once** on the last 40.
6. **Pin** the model and prompt version, and repeat step 5 when either changes.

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

The lenient judge has the *better* agreement and misses more than half of all failures. For quality control you want the strict one.

## Correct the score of an imperfect judge

A judge that catches 90% of failures and wrongly flags 17.5% of good outputs reports a failure rate that is too high. If you know both rates from validation, you can estimate the true one:

```python run What is the real failure rate?
def true_rate(reported, caught, alarms):
    return min(1, max(0, (reported - alarms) / (caught - alarms)))
for reported in (0.175, 0.25, 0.32, 0.50):
    print(f"judge says {reported:.1%} fail -> really about {true_rate(reported, 0.90, 0.175):.1%}")
```

At 17.5% reported, there may be *no* real failures: it is all false alarm. Never show management a raw judge score without this knowledge.

## Writing the rubric

| Vague | Usable |
|---|---|
| "Is the answer helpful?" | "Does it answer the question that was asked? Fail if the user would have to ask again" |
| "Is the tone right?" | "Fail if it blames the customer, uses more than one exclamation mark, or makes a joke about the problem" |
| "Rate accuracy 1 to 5" | "List every number and date. Fail if one is not in the source" |

One judge for each criterion. A judge with five criteria gives one blurred opinion. Several small judges with a cheap model often cost less than one big one, and tell you *which* thing broke.

Give the judge what an expert would need: the question, the sources, the reference answer if you have one, and the rules that applied. A judge without the sources can only judge whether something *sounds* true.

## Comparing two versions with pairs

Hide which is which, show both orders, allow "tie", and count.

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

With a fixed order, you would have shipped the wrong version.

## Judges for agents

Give the judge the trace as well as the final answer, but shortened: goal, actions with results, final message. Ask specific things: "Did it claim to have done something with no matching successful tool call?" That one question finds the worst agent failures, and code can answer it if your traces are structured.

## Can a model judge itself?

It is often kind to its own style, and shares its own blind spots: if it did not know the fact while writing, it does not know it while judging. Use a different model, or give it something it did not have before, such as the sources, a test result or a calculator. Then even the same model becomes a useful critic.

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
