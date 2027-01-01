---
title: Score how well two sentences match
stage: The words of the language
file: score.py
gives: One number that says how well two sentences match
prod: You just built a simple keyword search. At work you'd use BM25 in Elasticsearch or OpenSearch, or Postgres `tsvector`, usually alongside embeddings. Word overlap can't tell that "vacation" and "annual leave" mean the same thing, and embeddings tend to miss error codes and part numbers.
deep: hybrid-and-reranking#Keyword search is not obsolete
---
You can turn any sentence into a list of clean words. The program still does not understand what they mean, but it does not have to. A simple idea works surprisingly well: the more words two sentences share, the more likely they are about the same thing.

## Is this word in that list?

`in` asks whether a value is part of a list, and `not in` asks the opposite. With `and`, both conditions have to be true:

```python
known = ["reset", "password"]
print("password" in known)
print("dog" in known)
print("dog" not in known and "reset" in known)
```

```output
True
False
True
```

## Counting with a running total

To count, start at zero and add one each time you see what you are looking for:

```python
total = 0
for word in ["i", "forgot", "my", "password"]:
    if word in ["reset", "my", "password"]:
        total = total + 1
print(total)
```

```output
2
```

The words `my` and `password` are in both lists, so the total is 2.

## Two traps

**Small words match everything.** "How do I pay?" and "How do I sleep?" share three words, `how`, `do` and `i`, and still have nothing to do with each other. Such words are called **stop words**. They appear in nearly every sentence, so they say nothing about the topic. The code already has a list of them, named `SMALL`.

**Repeated words count again.** "Please, please, please help" would score three points with any sentence that contains one "please". A **set** solves this. It is a collection in which every value occurs only once:

```python
print(len(["please", "please", "help"]))
print(len(set(["please", "please", "help"])))
```

```output
3
2
```

```predict
Q: How many points should "How do I reset my password?" and "How do I change my password?" get, if stop words such as how, do, i and my do not count?
- 5 >> That counts how, do, i and my as well. They would match nearly any question.
+ 1 >> Only `password` is a real match. `reset` and `change` mean nearly the same here, but the program compares letters, not meaning.
- 0 >> `password` is in both, and it is not a stop word.
```

```build
=== task
`score(words, other)` counts the different words that appear in both lists, without the stop words.

The code already counts shared words, but it falls into both traps. Change the `if` so that words from `SMALL` are skipped. Then change the loop so that a repeated word counts only once.
=== starter
SMALL = ["how", "do", "i", "the", "a", "an", "is", "to", "my", "for", "what", "when", "who", "can", "am", "and", "of", "in", "me", "where"]

def score(words: list[str], other: list[str]) -> int:
    total = 0
    for word in words:
        if word in other:
            total = total + 1
    return total
=== lines
if word in other: :: Add a second condition: the word must also be `not in SMALL`. Join the two with `and`.
for word in words: :: Go through `set(words)` instead, so that every word comes up once.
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

## What you can do now

You have a **score**, one number for "how similar are these?". Later projects replace this function with better ones, but they keep the shape: two texts go in, one number comes out, and higher means closer.

You have also met its limit in the question above. "Reset" and "change" do not match, because this score only sees letters. Keep that in mind until the end of the project.

A score needs something to compare with. Next you give the program some knowledge.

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
