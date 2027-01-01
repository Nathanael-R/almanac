---
title: Cold start: what to show somebody new
stage: The parts that do the work
file: newcomer.py
gives: A sensible page for people you know nothing about
prod: You'll need this whenever you sort by an average: restaurants, sellers, prompt versions, support agents. Otherwise something with a single five-star vote goes to the top.
deep: maths-you-use | machine-learning
---
Somebody came to the magazine a minute ago. There is no history, so there is no profile, and nothing to compare. This is called the [[cold-start]] problem. The honest solution is simple: show what most people like. Readers give up to five stars, so take the articles with the best average.

And there "Soup from leftovers" stands at the top, with a perfect 5.0. From one vote. Perhaps it was the author's sister.

## A few average votes for everyone

An average from one vote says much less than one from forty. You could demand a minimum number of votes, but then good new articles would never appear. There is a gentler solution: pretend that every article starts with a few **imaginary votes** of average value.

```python
def fair(votes, usual, weight):
    return (sum(votes) + weight * usual) / (len(votes) + weight)

for votes in [[5], [4.6] * 40, []]:
    print(len(votes), "votes:", round(fair(votes, usual=4, weight=10), 2))
```

```output
1 votes: 4.09
40 votes: 4.48
0 votes: 4.0
```

- One vote of 5 hardly moves it from 4.
- Forty votes of 4.6 clearly outweigh the ten imaginary ones.
- Without any votes it is simply average, and nothing is divided by zero.

This is called a **Bayesian average**. You may have seen it on sites with film ratings.

## What is average?

You take it from your own data, as the average of all votes for all articles. A list comprehension with two `for` collects them:

```python
ratings = {"a": [4, 5], "b": [3]}
all_votes = [v for votes in ratings.values() for v in votes]
print(all_votes, sum(all_votes) / len(all_votes))
```

```output
[4, 5, 3] 4.0
```

```predict
Q: You raise the number of imaginary votes from 10 to 1,000. What happens to the ranking?
- Nothing, they are the same for everybody >> They are, but they weigh more and more against the real votes.
+ Nearly all articles get about the same rating >> With so many imaginary votes, forty real ones hardly count. The number must fit the amount of real votes.
- Articles with one vote move to the top >> They move even closer to the average.
```

```build
=== task
`starters` is finished. `fair_rating(votes, usual, weight)` still returns the plain average. Add the imaginary votes: `weight` of them, each with the value `usual`. Remember to count them in the divisor too.
=== starter
def fair_rating(votes: list[float], usual: float, weight: float = 10) -> float:
    return sum(votes) / len(votes)

def starters(ratings: dict[str, list[float]], k: int = 5) -> list[str]:
    all_votes = [v for votes in ratings.values() for v in votes]
    usual = sum(all_votes) / len(all_votes)
    return sorted(ratings, key=lambda key: (-fair_rating(ratings[key], usual), key))[:k]
=== lines
sum(votes) / len(votes) :: The plain average. One vote of 5 beats forty votes with 4.6. And an article without votes divides by zero.
=== check
One vote moves little :: abs(fair_rating([5], 4, 10) - 45 / 11) < 1e-9
Many votes win :: fair_rating([4.6] * 40, 4, 10) > fair_rating([5], 4, 10)
No votes at all :: fair_rating([], 4, 10) == 4
The one happy reader is not on top :: "f4" not in starters(RATINGS, 5)
=== helpers
from library import RATINGS
=== hint
`all_votes = [v for votes in ratings.values() for v in votes]`
=== solution
def fair_rating(votes: list[float], usual: float, weight: float = 10) -> float:
    return (sum(votes) + weight * usual) / (len(votes) + weight)

def starters(ratings: dict[str, list[float]], k: int = 5) -> list[str]:
    all_votes = [v for votes in ratings.values() for v in votes]
    usual = sum(all_votes) / len(all_votes)
    return sorted(ratings, key=lambda key: (-fair_rating(ratings[key], usual), key))[:k]
```

## What you have now

A sensible page for people you know nothing about, and a tool you will need whenever something is sorted by average rating: restaurants, sellers, or versions of a prompt.

All parts so far ask what is similar. The next lesson turns the question around.

```play How many votes until you believe it?
look :: With 0 imaginary votes you get the plain average.
range weight = 0 30 2 10 :: Imaginary votes
===
import view
from library import RATINGS, TITLES
from newcomer import fair_rating
usual = sum(sum(v) for v in RATINGS.values()) / sum(len(v) for v in RATINGS.values())
rows = sorted(((fair_rating(v, usual, weight), k) for k, v in RATINGS.items()), reverse=True)[:6]
view.table(["Article", "Votes", "Rating used"], [[TITLES[k], len(RATINGS[k]), f"{s:.2f}"] for s, k in rows])
```
