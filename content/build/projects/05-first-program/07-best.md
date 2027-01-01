---
title: Find the closest question
stage: The words of the language
file: best.py
gives: The one entry that fits the question best, and its score
prod: You'll write this loop all the time: go through everything, keep the best one. AI systems use it to pick the next word, the nearest document, or the best of five answers.
deep: hybrid-and-reranking#Rerank the shortlist
---
Two pieces are ready and waiting for each other. `score` says how well two sentences match, and the knowledge base holds questions with answers. Now you combine them: compare what the person typed with **every** stored question and keep the closest one.

## Using functions from your other files

Each lesson writes its own file. To use a function from another file, you **import** it by name, without the `.py`:

```python
from cleaning import clean
from score import score

print(score(clean("Reset password!"), clean("How do I reset my password?")))
```

```output
2
```

Read the last line from the inside out: both sentences are cleaned first, then the two word lists are scored.

## Keep the best one so far

How do you find the tallest person in a queue if you can only look at one person at a time? You remember the tallest so far, and you replace them whenever someone taller comes along. In code this needs two variables, one for the record and one for who holds it:

```python
winner = None
top = 0
for name, points in [("Ada", 3), ("Sam", 7), ("Kim", 5)]:
    if points > top:
        winner = name
        top = points
    print(name, "- best so far:", winner, top)
```

```output
Ada - best so far: Ada 3
Sam - best so far: Sam 7
Kim - best so far: Sam 7
```

When Kim arrives, 5 is not more than 7, so nothing changes. (`for name, points in ...` takes each pair apart into two variables.)

Both variables must be updated together. If you forgot `top = points`, the record would stay at 0 and everybody would beat it.

## Returning two values

A function can hand back two values at once, separated by a comma. The caller takes them apart the same way:

```python
def shortest_and_length(words):
    word = min(words, key=len)
    return word, len(word)

word, size = shortest_and_length(["portal", "HR", "ticket"])
print(word, size)
```

```output
HR 2
```

```predict
Q: Two entries have the same highest score. The loop uses `if points > top`. Which one wins?
+ The first one >> The second is not **more** than the record, so it does not replace the first.
- The last one >> That would need `>=`, "greater than or equal".
- Both are returned >> There is only one variable `winner`, and it holds one entry.
```

```build
=== task
`best(question, faq)` returns two values: the entry with the highest score, and that score.

- If two entries score the same, the first one wins.
- If nothing matches at all, or the list is empty, it returns `None, 0`.

The loop already computes `points` for every entry. The two mistakes are in the lines that keep the record.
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
if points >= 0: :: Every score is at least 0, so every entry replaces the one before and the last always wins. Compare with the record in `top`.
top = 0 :: This throws the new record away. Store the points that just won.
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

## What you can do now

The program finds the closest question even when it is worded differently, as long as some words agree. You will write this "go through everything and keep the best" loop many times. AI systems use it to choose the next word, the nearest document, or the best of several answers.

There is a problem, though. `best` returns the closest entry even if it is not close at all. Deciding when that is good enough is the next lesson.
