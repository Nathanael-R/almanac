---
title: Abstention: know when to say nothing
stage: Answer, or say no
file: abstention.py
node: decide
gives: No confident answers to questions the documents cannot answer
prod: Choose the threshold using labelled questions, then keep an eye on how often the system refuses. If refusals suddenly go up, search is often what broke.
deep: rag#Should it answer at all? | sampling#Why models make things up | machine-learning#Calibration: can you believe the score? | ai-ux#Doubt
---
"How many days of parental leave do fathers get?" The handbook says nothing about it. But it contains a paragraph about leave, with the words "25 days". The search finds it, the model reads it, and a father is told that he has 25 days of parental leave. He plans with that.

This is the most dangerous mistake of such systems, because the answer sounds good and even has a source. So a piece of code has to be allowed to say: *what I found is not good enough. I will not answer.* This is called [[abstention]].

## A line for the score

The reranker has given each chunk a score. If the best is below a certain line, there is no answer. But where should this line be?

- **Too low**: the system makes things up.
- **Too high**: it refuses questions that it could have answered.

You cannot avoid both completely. You can only choose which mistake is worse. An invented answer about parental leave does real damage. A refusal costs a minute. So here a wrong answer counts five times as much:

```python
examples = [(0.9, True), (0.7, True), (0.5, False), (0.4, True)]
for line in [0.4, 0.5, 0.7, 0.9]:
    made_up = sum(5 for score, answerable in examples if score >= line and not answerable)
    refused = sum(1 for score, answerable in examples if score < line and answerable)
    print(line, "| made up:", made_up, "| refused:", refused, "| cost:", made_up + refused)
```

```output
0.4 | made up: 5 | refused: 0 | cost: 5
0.5 | made up: 5 | refused: 1 | cost: 6
0.7 | made up: 0 | refused: 1 | cost: 1
0.9 | made up: 0 | refused: 2 | cost: 2
```

Each pair is the best score of a question, and whether the documents really contain an answer. The line at 0.7 is the cheapest.

It makes sense to try exactly the scores that occur. Between two of them, nothing changes.

## The empty case

If nothing was found, the list of scores is empty, and `max([])` raises an error. The emptiest search should be the easiest refusal:

```python
print(max([], default=0), max([0.3, 0.8], default=0))
```

```output
0 0.8
```

```predict
Q: The system suddenly refuses 21% of all questions instead of 8%. Nobody has changed the line. What do you do?
- Lower the line until it is 8% again >> That switches off the alarm and lets the fire burn.
+ Read what it refused >> Either people are asking something new, and documents are missing. Or the search is broken. The number alone does not tell you which.
- Nothing, it is just being careful >> The line is the same. So something else has changed.
```

```build
=== task
1. Set `THRESHOLD` to 0.6. It was chosen with the test questions.
2. `decide` should also work with an empty list, and then return `"abstain"`.
3. `pick_threshold` tries every score that occurs as a line, calculates the cost as in the example (`wrong_cost` for a made-up answer), and returns the cheapest. If two are equal, take the higher one.
=== starter
THRESHOLD = 0.3

def decide(scores: list[float], threshold: float = THRESHOLD) -> str:
    return "answer" if max(scores) >= threshold else "abstain"

def pick_threshold(examples: list[tuple[float, bool]], wrong_cost: float = 5) -> float:
    """examples: (best score, was it answerable?)"""
    return 0.5
=== lines
THRESHOLD = :: A number in code with no explanation is a **magic number**. This one should come from `pick_threshold` on labelled questions, and be chosen again whenever the model, the reranker or the documents change.
max(scores) :: No results at all means an empty list, and `max([])` crashes. The emptiest search should be the easiest refusal.
wrong_cost: float = 5 :: The most important line here is a business decision. A made-up answer about parental leave may cost a person their holiday plans. A refusal costs a minute. For a film recommender it could be the other way round. Ask the owner of the product.
return 0.5 :: "0.5 sounds fair" is how most thresholds are chosen. Raising it means fewer wrong answers (**precision**) and fewer answers at all (**coverage**). You cannot have both, only choose.
=== check
Answers when sure :: decide([0.9, 0.2], 0.6) == "answer"
Abstains when not :: decide([0.5, 0.2], 0.6) == "abstain"
Nothing found means abstain :: decide([], 0.6) == "abstain" :: `max(scores, default=0)`
Finds the separating line :: pick_threshold([(0.9, True), (0.8, True), (0.4, False)]) == 0.8 :: Try each score as the line. Below the line means abstain.
Expensive mistakes raise the line :: pick_threshold(_mixed(), 5) > pick_threshold(_mixed(), 0.5)
Your default stops the parental leave question :: decide([0.5]) == "abstain" and decide([0.66]) == "answer" :: Set `THRESHOLD` with what the demo above taught you.
=== helpers
def _mixed():
    return [(0.9, True), (0.7, False), (0.6, True), (0.5, True), (0.2, False)]
=== hint
For each candidate line `t` from the scores: `cost = sum(wrong_cost for s, ok in examples if s >= t and not ok) + sum(1 for s, ok in examples if s < t and ok)`. Take `min` with the key `(cost, -t)`.
=== solution
THRESHOLD = 0.6  # chosen with pick_threshold on the 12 labelled questions

def decide(scores: list[float], threshold: float = THRESHOLD) -> str:
    return "answer" if max(scores, default=0) >= threshold else "abstain"

def pick_threshold(examples: list[tuple[float, bool]], wrong_cost: float = 5) -> float:
    """examples: (best score, was it answerable?)"""
    def cost(line):
        made_up = sum(wrong_cost for score, answerable in examples if score >= line and not answerable)
        refused = sum(1 for score, answerable in examples if score < line and answerable)
        return made_up + refused
    return min({score for score, _ in examples}, key=lambda line: (cost(line), -line))
```

## What you have now

A system that says no when it does not know, at a line you can give reasons for. In the experiment, look for the question about parental leave while you move the line.

Do not simply copy the 0.6. If the reranker, the model or the documents change, the line has to be chosen again.

And when it does answer, is the source right?

```play Move the threshold
look :: Sweep it. On the left it invents, on the right it refuses good questions.
range threshold = 0 1 0.05 0.3 :: Minimum score to answer
===
from rerank import rerank
from vector_search import search
from toolkit import chunks_of, embed, QUESTIONS
import view
cs = [c for c in chunks_of() if c["owner"] == "acme" and c["current"]]
rows, wrong, silent = [], 0, 0
for q, facts, answerable in QUESTIONS:
    s = rerank(q, search(embed(q), cs, 8), 1)[0]["score"]
    yes = s >= threshold
    if yes and not answerable: wrong += 1
    if not yes and answerable: silent += 1
    rows.append((q, s, f"{s:.2f}", "good" if yes == answerable else "bad"))
view.figures([("Made something up", wrong, "bad" if wrong else "good"), ("Refused although it knew", silent, "bad" if silent else "good")])
view.bars(sorted(rows, key=lambda r: -r[1]), "Best score per question. Green: right decision")
```

```work Sade, product
"Our [[abstention]] rate went from 8% to 21% last week. Should I be worried?"
- "No, it's being careful." >> Careful about what? Nobody changed the line. Something else moved.
+ "Let me read what it refused. Either people ask new things, or retrieval broke." >> Both happen. New questions mean missing documents, a retrieval fault means a bug. The rate alone cannot tell you which.
- "I'll lower the threshold until it's 8% again." >> That turns the alarm off and leaves the fire. Now it makes things up instead.
```
