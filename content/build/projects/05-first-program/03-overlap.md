---
title: Count what two sentences share
stage: The words of the language
file: score.py
gives: One number that says how well two sentences match
prod: This is keyword search in its simplest form. In production teams use BM25 inside Postgres `tsvector`, Elasticsearch, or OpenSearch, and pair it with embeddings because pure word overlap misses synonyms like "vacation" vs "annual leave", while pure embeddings miss exact error codes and part numbers.
deep: hybrid-and-reranking#Keyword search is not obsolete
---
How does a program know which answer fits a question? It cannot understand either. But it can count how many words they share.

Two new things. `if word in other:` asks whether something is in a list. And `total = total + 1` looks wrong in maths, but in Python it means: take the old total, add one, put the label back on the result.

Small words such as "how" and "i" are in every question and tell us nothing. They are called **stop words**, and we skip them.

```build
=== task
`score(words, other)` counts the different words that are in both lists, without the stop words. A word that appears twice counts once.
=== starter
SMALL = ["how", "do", "i", "the", "a", "an", "is", "to", "my", "for", "what", "when", "who", "can", "am", "and", "of", "in", "me", "where"]

def score(words: list[str], other: list[str]) -> int:
    total = 0
    for word in words:
        if word in other:
            total = total + 1
    return total
=== lines
if word in other: :: "How do I…" matches every question that begins with "How do I…". Also ask for `word not in SMALL`, with `and` between the two.
for word in words: :: `set(words)` is the same collection without doubles. Otherwise "please please please" beats a real match.
=== check
Counts shared words :: score(["reset", "my", "password"], ["password", "reset"]) == 2
Small words do not count :: score(["how", "do", "i", "pay"], ["how", "do", "i", "sleep"]) == 0 :: `and word not in SMALL`
Doubles count once :: score(["please", "please"], ["please"]) == 1 :: `for word in set(words):`
Nothing in common :: score(["dog"], ["cat"]) == 0
=== helpers

=== hint
`for word in set(words):` and `if word in other and word not in SMALL:`.
=== solution
SMALL = ["how", "do", "i", "the", "a", "an", "is", "to", "my", "for", "what", "when", "who", "can", "am", "and", "of", "in", "me", "where"]

def score(words: list[str], other: list[str]) -> int:
    total = 0
    for word in set(words):
        if word in other and word not in SMALL:
            total = total + 1
    return total
```

```play Which words count?
text one = How do I reset my password? :: First sentence
text two = I forgot the password for my computer :: Second sentence
===
from score import score, SMALL
from cleaning import clean
import view
a, b = clean(one), clean(two)
view.chunks([{"text": w, "tone": "good" if w in b and w not in SMALL else "", "tag": "shared" if w in b and w not in SMALL else "stop word" if w in SMALL else "only here"} for w in dict.fromkeys(a)])
view.figures([("Score", score(a, b))])
```
