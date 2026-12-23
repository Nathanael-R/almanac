---
title: Somebody new, and one happy vote
stage: The parts that do the work
file: newcomer.py
gives: A sensible page for people you know nothing about
prod: Use the same formula wherever you sort by an average: restaurants, sellers, prompt variants, support agents. Sorting by a plain average puts the thing with one vote on top.
deep: maths-you-use | machine-learning
---
A person who came a minute ago has no history. This is the [[cold-start]] problem, and the honest answer is to show what most people like. But "Soup from leftovers" has a perfect 5.0, from one reader. Its author's sister, perhaps.

The fix: imagine that every article starts with a few average votes. One real vote hardly moves it. Forty do.

```build
=== task
`fair_rating` returns the average after adding `weight` imaginary votes of value `usual`. `starters` computes `usual` as the average of **all** votes of all articles, and returns the `k` ids with the highest fair rating, then by id.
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
