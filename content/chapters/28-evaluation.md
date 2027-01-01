---
title: Evaluation fundamentals
part: Evaluation
minutes: 13
summary: The skill that separates people who demo from people who ship.
book: 3:113-118; 4:159-208
terms: evaluation criteria guideline pipeline test set annotation evaluate
---
Your assistant gave a poor answer yesterday. You changed the prompt, tried the same question again, and now the answer is good. Is the product better? You cannot know. You have repaired one answer, and perhaps spoiled ten others that you did not look at. This part of the book is about finding out, and it is the part that most teams skip.

After this chapter you can:

- find out from real outputs what goes wrong most often
- build a set of test cases that checks itself
- tell a real improvement from a lucky run
- report the quality of a product in three honest lines

You need some output of a language model to look at, and a little Python. The idea of [a test set](#/c/machine-learning) comes from the chapter on machine learning.

## Why this decides everything

An **evaluation** is a set of questions with a way to mark the answers. You run it before and after every change, and compare. That sounds modest. Look at what it changes.

Without it, every change is a guess, and every discussion is about taste: "I find the new version friendlier." With it, you can try a new model in an afternoon. You notice that something broke before your customers do. And if somebody asks how good the product is, you have an answer.

The work goes in a circle, and this chapter follows it from the left to the right:

```flow The loop
Look at real outputs -> Name the failures -> Build cases for each -> Score automatically -> Change one thing -> Compare -> Ship and watch
```

## Start by reading

Most people begin by looking for the right metric. Begin with reading instead. Take 50 to 100 real conversations, and write one plain sentence about each: what went wrong *first*? "It explained the refund policy, but the customer asked where the refund is."

Then put similar sentences together. Usually three or four causes explain most of the failures, and at least one of them surprises you.

Those causes are what you test. Do not test "helpfulness" because a library offers it. Nobody can repair a low helpfulness. "It promises things it cannot do" can be repaired by Friday.

## Building the set

You know now what to test. Next you need questions, and there are four places to get them:

| Source | Gives you |
|---|---|
| Production logs | The questions people really ask |
| Support tickets and complaints | The failures that hurt |
| Domain experts | Correct answers and edge cases |
| A model, reviewed by a person | Volume, and variations |

Do not collect only the questions that your product likes. You need easy ones and typical ones, hard ones, some that cannot be answered at all, and some from people who mean harm. Each kind shows another weakness.

Start with 30 cases. That is enough to notice something large. Later you will want a few hundred. The set grows almost by itself if you keep one habit: **every fault that a user reports becomes a new case.** Then the same fault cannot return without being noticed.

```note contexttrace When an eval set stops teaching you anything
A five-case smoke test hits 100% fast, whether you are extracting clean PDFs in an **Invoice extractor**, comparing variants in **Prompt lab**, or running **ContextTrace** with `top_k=5` over five short policies where retrieval returns almost the entire corpus. Once a suite saturates at 100%, it can no longer tell a real improvement from a regression. Grow the set in **Eval lab** with harder slices (hundreds of near-duplicate handbook pages, skewed multi-page invoices, ambiguous edge cases, and unanswerable prompts) so failures stay visible and measurable.
```

## Three kinds of grader

Each case needs somebody or something that says whether the answer is good. That is a **grader**, and there are three kinds:

1. **Code.** Is the number right? Is the JSON valid? Do the tests pass? It is quick, costs nothing, and always gives the same verdict. Use it wherever you can.
2. **A model.** Is the tone right? Is each claim supported? A model can judge what code cannot, but it makes mistakes, so you have to check it. [A later chapter](#/c/llm-judges) shows how.
3. **People.** They are the standard for the other two. They are also slow and expensive, so give them samples.

Whichever you use, ask for *pass* or *fail*, and not for a mark from 1 to 10. Two people will argue for a long time about whether an answer is a 6 or a 7. Whether it may be sent to a customer is something they can agree on.

## A case is a small contract

More can be checked by code than people think. You do not compare the whole answer with a model answer, because there are a hundred good ways to say the same thing. Instead you write down what *must* be in it, what must *not* be in it, and how long it may be.

The program below does that for two cases. The patterns such as `\b1182\b` are regular expressions: this one means "the number 1182, standing alone". Read the two answers in `outputs` first. Which one would you let through?

```python run Cases with checks built in
import re
cases = [
    {"id": "refund-status", "tags": ["order"], "input": "Where is my refund for 1182?",
     "must": [r"\b1182\b", r"3 to 5 (working )?days"], "must_not": [r"I have (refunded|cancelled)"], "max_words": 60},
    {"id": "no-answer", "tags": ["unanswerable"], "input": "Do you ship to the Moon?",
     "must": [r"(do not|don't|cannot|can't)"], "must_not": [r"\d+ days"], "max_words": 40},
]
outputs = {
    "refund-status": "Your refund for order 1182 was sent on Monday. Banks usually take 3 to 5 working days.",
    "no-answer": "Great question! Delivery takes 4 days.",
}
def grade(case, out):
    problems = [f"missing /{p}/" for p in case["must"] if not re.search(p, out, re.I)]
    problems += [f"forbidden /{p}/" for p in case["must_not"] if re.search(p, out, re.I)]
    if len(out.split()) > case["max_words"]: problems.append("too long")
    return problems
for c in cases:
    p = grade(c, outputs[c["id"]])
    print(f"{'PASS' if not p else 'FAIL'}  {c['id']:14s} {c['tags']} {p}")
```

The first passes. The second fails for two reasons, and both are printed: it does not say that we cannot ship to the Moon, and it names a delivery time instead.

Give the reasons, always. A failure that explains itself is repaired on the same day. A bare "FAIL" is put off until next week.

## One afternoon, from nothing to a first evaluation

All this can sound like a project of several weeks. It fits into an afternoon. Here is one, for a support assistant.

**13:00 Read.** Fifty real answers in a table. One sentence for each: what went wrong first?

**14:00 Group.** The sentences form piles:

| Pile | Count | Example |
|---|---|---|
| Says something true but does not answer the question | 9 | Explains the refund policy when asked "where is my refund?" |
| Promises an action it cannot do | 5 | "I have cancelled it for you" |
| Uses an old policy | 4 | 14 days instead of 30 |
| Far too long | 3 | |
| Fine | 29 | |

**14:45 Choose graders.**
- *Promises an action*: code. Look for sentences like "I have cancelled" when no tool was called.
- *Old policy*: code. The right number is known.
- *Does not answer the question*: a model as judge, with this one criterion.
- *Too long*: code. Count the words.

**15:30 Write cases** for the three largest piles. Add ten that already work, so that you notice if you break them.

**16:30 Run the present version.** 58%. Everybody is a little shocked. But from now on there is a number that can go up.

Notice what is missing: "helpfulness 4.2 out of 5". Nobody could have done anything with that.

## Two sets with different jobs

After a few weeks, your set contains cases that always pass and cases that are still too hard. Do not mix them, because they answer different questions.

- **The regression set** contains what must keep working. It should be close to 100%. If a case fails here, you do not release.
- **The capability set** contains what you would *like* to be able to do. Between 30% and 70% is healthy, because it leaves something to improve. When it reaches 90%, move the solved cases into the regression set and look for harder ones.

In one pot, the two give you a number that is always about 85%. It never moves, and it never tells you anything.

## Slices

Even within one set, a single number can hide a disaster. So give each case a few labels, such as language, subject, length, or kind of customer, and look at the result for each label.

"88% overall" is wallpaper. "88% overall, 61% in German" is a finding, and somebody can begin to work on it. Such a part of the cases is called a **slice**.

It also works the other way round. An improvement on average may be a step back for one group, and that group may be your most important customer:

```note pitfall Top-line averages hide tenant regressions
If your release gate checks only one aggregate pass rate, a prompt rewrite that lifts short English queries from 84% to 91% can crater multi-document enterprise questions or non-English tickets from 80% to 48% while the overall average still ticks up. Ship that change and your highest-value customer segment breaks silently until churn hits. Gate releases on per-slice floors and keep a held-out split you never tune on.
```

## Compare properly

You have a set and a grader. Now there are two versions of the prompt. One gets 84%, the other 88%. Which is better? With few cases, that difference can be luck. Try in the lab how much a result jumps about, depending on how many cases you have:

```lab samples
```

There is a trick that gets more out of the same cases. Run both versions on the *same* questions, and look only at those where they disagree. Where both are right or both are wrong, you learn nothing about which is better.

Suppose they disagree on ten cases, and version B wins nine of them. If both were equally good, that would be like throwing a coin ten times and getting nine heads. It is possible, but rare. The **sign test** calculates how rare. In the exercise you write it:

```exercise Which version won?
`a` and `b` are lists of booleans for the same cases. Return `(a_only, b_only, p)`, where `p` is the two-sided sign test: the chance of a split at least this uneven if both versions were equally good.
=== starter
from math import comb

def compare(a, b):
    return (0, 0, 1.0)

old = [True] * 40 + [False] * 10
new = [True] * 39 + [False] * 1 + [True] * 9 + [False] * 1
print(compare(old, new))
=== check
Counts the disagreements :: compare(old, new)[:2] == (1, 9)
Correct probability :: abs(compare(old, new)[2] - 0.021484375) < 1e-9
No difference :: compare([True, False], [True, False]) == (0, 0, 1.0)
Never above 1 :: compare([True, False], [False, True])[2] == 1.0
=== hint
Let `n = a_only + b_only` and `k = min(a_only, b_only)`. Sum `comb(n, i) for i in range(k + 1)`, divide by `2 ** n`, double it, and cap at 1.
=== solution
from math import comb

def compare(a, b):
    a_only = sum(x and not y for x, y in zip(a, b))
    b_only = sum(y and not x for x, y in zip(a, b))
    n, k = a_only + b_only, min(a_only, b_only)
    if n == 0:
        return (0, 0, 1.0)
    p = 2 * sum(comb(n, i) for i in range(k + 1)) / 2 ** n
    return (a_only, b_only, min(1.0, p))

old = [True] * 40 + [False] * 10
new = [True] * 39 + [False] * 1 + [True] * 9 + [False] * 1
print(compare(old, new))
```

## Noise you create yourself

There is a second source of luck: the model itself. It does not give the same answer each time. So before you believe any difference, run the *same* version twice. If it scores 84% and then 88%, you know what your measurements are worth. An improvement of three points means nothing here.

Three things make the measurement calmer: more cases, several runs for each case, and graders that do not waver. If a judge passes the same answer today and fails it tomorrow, repair the judge first.

Write the size of this noise into every report, next to the result.

## Record enough to repeat it

In three months somebody will ask: "Why did we have 91% in March?" You can only answer if you wrote down what was running then. For each run, store the version of the cases, the version of the prompt, the model with its settings, the state of the code, and *every single answer* with its verdict.

Let the program do this. People forget it on exactly the day it matters.

The stored answers are more useful than they seem. If you improve a grader next month, you can mark the old answers again, without calling the model once more.

```note production Bespoke scripts vs dedicated eval platforms
A lightweight Python runner writing JSONL files to Git works well up to a few hundred cases and a small team: zero vendor lock-in, trivial CI integration, and full control over custom graders. Once product managers, domain experts, and multiple engineers need trace diffs, dataset versioning, and human review queues, tools like Braintrust, Promptfoo, Langfuse, or Arize Phoenix pay for themselves quickly. Pick self-hosted open-source options if sensitive transcripts cannot leave your VPC.
```

## Common ways to fool yourself

You have now built an evaluation. It can still lie to you, and usually you helped it. These six are the most common:

1. **You report on the cases you used for improving.** After thirty changes, the prompt fits those cases and nothing else. Keep a third of them hidden.
2. **The author of the prompt wrote the cases.** They test what the author already thought of.
3. **The cases are too easy.** If a simple rule would pass them, they say nothing about your model.
4. **You changed the grader and the prompt at the same time.** Which of the two moved the number?
5. **You removed cases that were "not fair".** Sometimes that is right. Write down why, each time.
6. **You report the quality and not the price.** Two points more for three times the cost is a decision, not a success.

## What to tell your manager

At the end somebody wants to know how it is going, and has one minute. Three lines are enough:

> On 240 real questions, version 7 answers 86% correctly. The version before it had 79%. It is weakest when a question concerns several orders (62%). Promises that we cannot keep went from 5 to 0.

That says how good it is, compared with what, where it is weak, and that the worst fault has disappeared. Compare it with "the new version feels much better".

One caution about the zero. "0 of 240" does not mean "never". A useful rule: if something did not happen in *n* cases, its true rate is probably below 3 ÷ *n*. Here that is about 1.3%, and with a hundred thousand customers that is still a good number of people.

## What to remember

- Read real outputs first. The groups of failures tell you what to test.
- Let code do the marking where it can, and ask for pass or fail.
- Keep what must work apart from what you hope for, and look at each slice.
- Compare two versions on the same cases, and look at where they disagree.
- Run the same version twice before you believe a difference.

A system that searches and then answers has two places where it can fail. [The next chapter](#/c/retrieval-evaluation) measures them separately. To build your own evaluation tool, take [the eval lab](#/b/eval-lab).

```quiz
Q: Your evaluation has scored 100% for a month. What does that mean?
- The product is finished
+ The set is too easy to guide you
- The model is excellent
> Add harder and more recent cases until something fails. A useful set leaves room to improve.

Q: What is the best first step for a new AI feature's evaluation?
- Pick a framework
+ Read real outputs and list what goes wrong
- Write 500 synthetic questions
> Metrics should measure the failures you actually have. You only learn those by looking.

Q: The same version scores 84% on Monday and 88% on Tuesday. A new prompt scores 87%. What do you conclude?
- The new prompt is better than Monday's
+ Nothing yet: the difference is within your own noise
- The new prompt is worse
> Measure how much an unchanged system varies before you interpret small differences.

Q: Your regression set and your capability set should score roughly:
- Both 100%
+ Near 100%, and somewhere around half
- Both about 80%
> One protects what works. The other shows where to go, so it has to contain failures.
```
