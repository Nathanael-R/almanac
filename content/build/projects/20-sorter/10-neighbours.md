---
title: Classify a message by its nearest neighbours
stage: The parts that do the work
file: neighbours.py
gives: A working classifier from twelve examples and no training
prod: This is [[knn]], short for k-nearest neighbours. To add a category you add a few labelled examples, and there's nothing to retrain. That makes it a good place to start before you train a classifier of your own.
deep: machine-learning#A classifier on embeddings | embeddings#What an embedding model does | machine-learning#When classic ML beats an LLM
---
Support messages arrive all day, and each one has to go to a team: billing, access or bug. You could write rules such as "if it contains *invoice*, it is billing". People write in too many ways for that. But you do have a few messages that somebody has sorted already. So here is another idea: find the ones that are **most similar** to the new message, and copy their team.

## Turn text into numbers

A computer cannot compare meanings directly. An [[embedding]] model helps. It turns a text into a list of numbers, a **vector**, so that texts with a similar meaning get similar numbers. Real ones have hundreds of numbers. The small stand-in in `tickets.py` has eight:

```python
from tickets import embed

for text in ["my card was declined", "refund my payment", "I cannot log in"]:
    print([round(x, 1) for x in embed(text)], text)
```

```output
[1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0] my card was declined
[1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0] refund my payment
[0.0, 0.8, 0.0, 0.0, 0.0, 0.0, 0.6, 0.0] I cannot log in
```

To compare two vectors, multiply them number by number and add up the results. This is the **dot product**. With vectors of length 1, as here, it is 1 for the same direction and 0 for nothing in common:

```python
from tickets import embed

def similarity(a, b):
    return sum(x * y for x, y in zip(a, b))

new = embed("why was my card charged twice")
for text in ["please refund my payment", "I cannot log in"]:
    print(round(similarity(new, embed(text)), 2), text)
```

```output
0.93 please refund my payment
0.0 I cannot log in
```

## Let several neighbours vote

You could take only the most similar example. But if that one was sorted wrongly by a tired colleague, every message like it goes wrong too. So the three nearest vote. A closer neighbour gets more weight: its vote counts as much as its similarity.

## How sure is it?

A classifier should also say how sure it is. Two things matter:

- **Do the voters agree?** That is the winner's share of all votes.
- **Are they near?** Three voters may agree and still be far away from the message.

Multiply the share by the best similarity among the winner's votes, and you have a number that is high only when both are true. Here are neighbours with 0.9 for bug, 0.6 for bug and 0.5 for billing:

```python
from collections import defaultdict

votes = defaultdict(float)
for score, label in [(0.9, "bug"), (0.6, "bug"), (0.5, "billing")]:
    votes[label] += score
print(dict(votes))
share = votes["bug"] / sum(votes.values())
print(share, share * 0.9)
```

```output
{'bug': 1.5, 'billing': 0.5}
0.75 0.675
```

A `defaultdict(float)` starts every new key at 0.0, so you can add to it immediately.

```predict
Q: Somebody writes "do you have an office in Lagos?". No example is about offices. What does a vote among the three nearest give?
- No answer, because nothing is similar >> There are always three nearest ones, however far away they are.
+ Some team, with a low confidence >> The vote always has a winner. Only the similarity shows that the winner means nothing here.
- Billing, because most messages are about money >> The number of messages does not count, only the three nearest.
```

```build
=== task
`classify(vector, examples, k)` gets a list of `(vector, label)` pairs. At the moment, one single neighbour decides.

1. Take the `k` examples with the highest similarity.
2. Add up the similarities for each label. The label with the highest **sum** wins.
3. Return the label and the confidence: its share of the total, times the best similarity among its own votes. If the total is 0 or less, the confidence is 0.0.
=== starter
from collections import defaultdict

def classify(vector: list[float], examples: list[tuple[list[float], str]], k: int = 3) -> tuple[str, float]:
    scored = [(sum(a * b for a, b in zip(vector, v)), label) for v, label in examples]
    best = max(scored)
    return best[1], best[0]
=== lines
sum(a * b :: The dot product. These vectors have length 1, so it is the same as [[cosine-similarity]].
best = max(scored) :: One neighbour decides alone. One wrongly labelled example then misleads every message near it. Three or five votes are steadier.
return best[1] :: The share says how united the voters are. Multiplying by the best similarity says how near they are. Without that, something completely off-topic gets three weak votes and full confidence.
=== check
Majority beats one stray :: classify([1, 0], [([1, 0], "x"), ([0.9, 0.1], "y"), ([0.9, 0.2], "y")])[0] == "y"
Only k may vote :: classify([1, 0], [([1, 0], "x")] + [([0.1, 1], "y")] * 9, k=1)[0] == "x"
Sure when near and united :: classify([1, 0], [([1, 0], "x")] * 3)[1] > 0.99
Unsure when far :: classify([1, 0], [([0.1, 0.9], "x")] * 3)[1] < 0.2
=== hint
`nearest = sorted(scored, reverse=True)[:k]`, add up similarities per label in a `defaultdict(float)`, take the largest. Guard against a total of 0.
=== solution
from collections import defaultdict

def classify(vector: list[float], examples: list[tuple[list[float], str]], k: int = 3) -> tuple[str, float]:
    scored = [(sum(a * b for a, b in zip(vector, v)), label) for v, label in examples]
    nearest = sorted(scored, reverse=True)[:k]
    votes = defaultdict(float)
    for score, label in nearest:
        votes[label] += score
    winner = max(votes, key=votes.get)
    total = sum(votes.values())
    if total <= 0:
        return winner, 0.0
    return winner, votes[winner] / total * max(s for s, l in nearest if l == winner)
```

## What you have now

A classifier without any training. To add a new team, you add a few examples. This method is called [[knn|k-nearest neighbours]].

How good is it? "It looks fine" is not an answer, and even "80% correct" hides something important. You look at that next.
