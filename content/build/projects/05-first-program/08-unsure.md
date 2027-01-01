---
title: Decide when to say "I don't know"
stage: The words of the language
file: replies.py
gives: An answer when the program is sure, and honesty when it is not
prod: Knowing when to say "I don't know" is called abstention. It's one `if` in the code, but teams can spend weeks arguing about where to set the line.
deep: rag#Knowing when not to answer
---
`best` returns the closest entry it can find, even when that entry is far off. Ask *"Who won the train race?"* and it shares one word, "train", with the question about train tickets. Without a limit, your help desk would explain how to hand in a receipt.

A wrong answer given with confidence does more damage than no answer. So the program needs a rule for staying quiet. In AI systems, choosing not to answer is called **[[abstention]]**.

## A threshold

The rule is a minimum score. If the best match reaches it, answer. If not, say so. Such a limit is called a **threshold**:

```python
def answer_or_not(points, needed=2):
    if points >= needed:
        return "answer"
    return "I don't know"

print(answer_or_not(3))
print(answer_or_not(1))
print(answer_or_not(1, needed=1))
```

```output
answer
I don't know
answer
```

`needed=2` in the first line is a **default value**. A caller who does not mention `needed` gets 2, and a caller who wants another limit can pass it, as in the last line.

## Short questions need a lower bar

Someone types only "Password?". That question has one useful word, so it can never score 2 points, even if it matches perfectly. For such a question, one match has to be enough. Python's `min` and `max` pick the smaller and the larger of two values:

```python
for useful in [0, 1, 2, 5]:
    print(useful, "useful words -> needs", min(2, max(1, useful)))
```

```output
0 useful words -> needs 1
1 useful words -> needs 1
2 useful words -> needs 2
5 useful words -> needs 2
```

`max(1, useful)` makes sure that at least one match is always required. `min(2, ...)` makes sure that long questions need no more than two.

The line that counts the useful words is a compact loop, called a **list comprehension**. `[word for word in words if word not in SMALL]` builds a new list with only the words that pass the test. It does the same as an empty list, a `for`, an `if` and an `append`.

```predict
Q: The knowledge base is empty, so `best` returns `None, 0`. What happens at `entry["a"]`?
- It gives an empty text >> `None` has no entries to look up, not even empty ones.
+ The program stops with *'NoneType' object is not subscriptable* >> In plain words: "you tried to look something up in nothing". Check for `None` before you use the entry.
- It gives `None` >> It would be convenient, but Python refuses to look inside `None`.
```

```build
=== task
`reply(question, faq, needed=2)` returns the answer of the best entry if its score is high enough, and the text in `UNKNOWN` otherwise.

1. When there is no best entry, `entry` is `None`. Return `UNKNOWN` in that case. In Python you check it with `entry is None`.
2. Compare `points` with the limit from the lesson: `needed`, but lower for questions with few useful words. The number of useful words is already in `useful`.
=== starter
from best import best
from cleaning import clean
from score import SMALL

UNKNOWN = "I don't know that yet. I have written it down for the team."

def reply(question: str, faq: list[dict], needed: int = 2) -> str:
    entry, points = best(question, faq)
    if entry == "":
        return UNKNOWN
    useful = len([word for word in set(clean(question)) if word not in SMALL])
    if points >= 0:
        return entry["a"]
    return UNKNOWN
=== lines
if points >= 0: :: This lets everything through. Compare with the smaller of `needed` and the number of useful words, but never less than 1.
if entry == "": :: "Nothing found" is `None`, not an empty text. As it stands, the check never applies and `entry["a"]` crashes.
=== check
Answers what it knows :: reply("How do I reset my password?", FAQ) == "Login page."
One useful word can be enough :: reply("Password?", FAQ) == "Login page."
One word of many is not :: reply("Who stole the password list yesterday?", FAQ) == UNKNOWN
Nothing fits :: reply("Can I bring my dog?", FAQ) == UNKNOWN :: `if entry is None: return UNKNOWN`
The line can move :: reply("Who stole the password list yesterday?", FAQ, needed=1) == "Login page."
=== helpers
FAQ = [{"q": "How do I reset my password?", "a": "Login page."}]
=== hint
First `if entry is None: return UNKNOWN`. Then compare: `points >= min(needed, max(1, useful))`.
=== solution
from best import best
from cleaning import clean
from score import SMALL

UNKNOWN = "I don't know that yet. I have written it down for the team."

def reply(question: str, faq: list[dict], needed: int = 2) -> str:
    entry, points = best(question, faq)
    if entry is None:
        return UNKNOWN
    useful = len([word for word in set(clean(question)) if word not in SMALL])
    if points >= min(needed, max(1, useful)):
        return entry["a"]
    return UNKNOWN
```

## What you can do now

The core of the help desk is complete: clean, compare, find the best, decide. Try the demo and move the limit. With 1 it answers nonsense, and with 3 it refuses good questions. No setting is right for every question, so in later projects you will **measure** the mistakes on both sides instead of guessing.

So far, everything the program knows is written inside the code. The second half of this project turns it into a tool that other people can use, starting with a file they can edit.

```play Move the line
look :: Set it to 1 and it answers nonsense. Set it to 3 and it refuses good questions. No number is right for both. That is why later projects measure instead of guess.
pick needed = 2:2 words, 1:1 word, 3:3 words :: It answers from
===
from replies import reply, UNKNOWN
from handbook import TEXT
import view
faq = [{"q": b.split("\n")[0][3:], "a": b.split("\n")[1][3:]} for b in TEXT.strip().split("\n\n")]
asked = [("How do I reset my password?", True), ("Ask for vacation", True), ("Who won the train race yesterday?", False), ("Is the login page down?", False), ("Hand in train tickets", True)]
rows = []
for q, known in asked:
    said = reply(q, faq, needed)
    rows.append((q, "answers" if said != UNKNOWN else "I don't know", "right" if (said != UNKNOWN) == known else "WRONG"))
view.table(["Question", "It", "Was that right?"], rows)
view.figures([("Right", f"{sum(r[2] == 'right' for r in rows)} of {len(rows)}")])
```
