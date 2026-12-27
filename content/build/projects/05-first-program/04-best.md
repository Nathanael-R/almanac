---
title: Find the best answer
stage: The words of the language
file: best.py
gives: The one entry that fits the question best
prod: You'll write this loop all the time: go through everything, keep the best one. AI systems use it to pick the next word, the nearest document, or the best of five answers.
deep: hybrid-and-reranking#Rerank the shortlist
---
A **dictionary** keeps values under names instead of positions:

`{"q": "How do I ask for vacation?", "a": "Ask in the HR portal."}`

If this is called `entry`, then `entry["q"]` is the question and `entry["a"]` the answer. Nearly all data that AI engineers handle looks like this, including every request to a model.

Our knowledge is a **list of dictionaries**. To find the best one we go through them, and remember the winner so far.

```build
=== task
`best(question, faq)` returns two values: the entry with the highest score, and that score. If two are equal, the first one wins. For an empty list it returns `None, 0`. `None` is Python's word for "nothing there".
=== starter
from cleaning import clean
from score import score

def best(question: str, faq: list[dict]) -> tuple:
    winner = None
    top = 0
    for entry in faq:
        points = score(clean(question), clean(entry["q"]))
        if points >= 0:
            winner = entry
            top = 0
    return winner, top
=== lines
if points >= 0: :: Every entry passes this, so the last one always wins. It should only replace the winner when it is **better** than the best so far.
top = 0 :: Remember the new record, or the next one with a single point beats it.
=== check
Finds the right one :: best("reset password", FAQ)[0]["a"] == "Login page."
And its score :: best("reset password", FAQ)[1] == 2 :: `top = points`
The first of two equals :: best("password", [{"q": "password", "a": "1"}, {"q": "password", "a": "2"}])[0]["a"] == "1" :: `>` and not `>=`
The best need not be last :: best("vacation days", FAQ)[0]["a"] == "HR portal."
Empty list :: best("hello", []) == (None, 0)
=== helpers
FAQ = [{"q": "How many vacation days?", "a": "HR portal."}, {"q": "How do I reset my password?", "a": "Login page."}, {"q": "A new password every year?", "a": "No."}]
=== hint
`if points > top:` then set both `winner = entry` and `top = points`.
=== solution
from cleaning import clean
from score import score

def best(question: str, faq: list[dict]) -> tuple:
    winner = None
    top = 0
    for entry in faq:
        points = score(clean(question), clean(entry["q"]))
        if points > top:
            winner = entry
            top = points
    return winner, top
```
