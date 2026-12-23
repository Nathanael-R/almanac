---
title: Say "I don't know"
stage: The words of the language
file: replies.py
gives: An answer when the program is sure, and honesty when it is not
prod: This one `if` separates useful AI products from embarrassing ones. At work it is called abstention, and teams argue for weeks about where the line should be.
deep: rag#Knowing when not to answer
---
`best` always finds something if at least one word fits. Ask *"Who won the train race?"* and it shares the word "train" with the ticket question. Without a limit, your program would proudly explain how to hand in a receipt.

So we ask for a minimum. Choosing not to answer is called **[[abstention]]**.

`needed=2` in the first line is a **default**: whoever calls the function may give another number, or leave it out.

```build
=== task
`reply(question, faq, needed=2)` gives the answer of the best entry if its score is at least `needed`. A very short question, with only one useful word, may pass with one. Otherwise it gives the text in `UNKNOWN`.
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
if points >= 0: :: This lets everything through. Compare with `needed`. But "Vacation?" has just one useful word and can never reach 2, so use the smaller of the two: `min(needed, max(1, useful))`.
if entry == "": :: Nothing found is `None`, not an empty text. Without this line, `entry["a"]` crashes with *'NoneType' object is not subscriptable*. You will meet that error a hundred times.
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
