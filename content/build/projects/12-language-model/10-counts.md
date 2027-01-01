---
title: Predict the next word by counting
stage: The parts that do the work
file: counts.py
gives: A model that knows what usually comes next
prod: Speech recognition and spell checkers ran on counting models like this for decades. They're still handy when a model has to fit in a few megabytes.
deep: sampling#One token at a time | transformers#The problem attention solves
---
**What is a [[language-model]]?** A program that is given some text and says how likely each possible next token is. That is all it does. A chatbot takes one of these tokens, adds it to the text, and asks again.

How can a program know what comes next? The simplest way is to look at a lot of text and count. If *the* was followed by *cat* four times and by *dog* twice, then *cat* is the better guess after *the*.

## Counting what follows

You need one `Counter` for every word, holding the words that came after it. With a normal dictionary you would have to check each time whether the word is already there. A `defaultdict` creates the missing entry by itself:

```python
from collections import Counter, defaultdict

follows = defaultdict(Counter)
words = "a b a c a b".split()
for now, then in zip(words, words[1:]):
    follows[now][then] += 1
print(follows["a"])
print(follows["b"])
```

```output
Counter({'b': 2, 'c': 1})
Counter({'a': 1})
```

`zip(words, words[1:])` puts each word next to its right-hand neighbour, as in the tokenizer.

This table is everything the model has learned. Such learned numbers are called [[parameters]]. Yours has about 80. Large models have hundreds of billions, but they too are only numbers that were fitted to text.

## From counts to probabilities

"Twice" says little unless you know "out of how many". So divide each count by the total. The results lie between 0 and 1 and add up to 1:

```python
counts = {"b": 2, "c": 1}
total = sum(counts.values())
print(total)
print({word: n / total for word, n in counts.items()})
```

```output
3
{'b': 0.6666666666666666, 'c': 0.3333333333333333}
```

The second line is a **dictionary comprehension**. It builds a new dictionary with the same keys and new values, in a single line.

One warning: asking a `defaultdict` for a missing key **creates** it, even if you only wanted to look. `model.get(word, Counter())` looks without changing anything.

```predict
Q: In the training text, *the* is followed by *cat* 4 times, by *dog* 3 times and by *mat* once. How likely is *dog* after *the*?
- 3 >> That is the count. A probability lies between 0 and 1.
+ 3 / 8, or 37.5% >> The total is 4 + 3 + 1 = 8.
- 1 / 3, since there are three words >> That would be right if all three were equally common.
```

```build
=== task
- `learn(words)` returns a table that says, for each word, how often each other word followed it. The loop is missing.
- `next_probs(model, word)` returns the probabilities of the words that can follow. They add up to 1. For a word the model never saw, return an empty dictionary.
=== starter
from collections import Counter, defaultdict

def learn(words: list[str]) -> dict[str, Counter]:
    follows = defaultdict(Counter)
    return follows

def next_probs(model: dict[str, Counter], word: str) -> dict[str, float]:
    return dict(model[word])
=== lines
follows = :: One `Counter` per word. Fill it with a loop over neighbouring words.
return dict(model[word]) :: These are still counts, and an unknown word would be created here. Use `.get`, then divide each count by the total.
=== check
Counts what follows :: learn("a b a b a c".split())["a"]["b"] == 2 :: `for now, then in zip(words, words[1:])`
Adds up to one :: abs(sum(next_probs(learn("a b a c a b".split()), "a").values()) - 1) < 1e-9
Right proportions :: abs(next_probs(learn("a b a c a b".split()), "a")["b"] - 2/3) < 1e-9
Unknown word :: next_probs(learn(["a", "b"]), "zebra") == {}
=== hint
`total = sum(counts.values())`, then `{w: n / total for w, n in counts.items()}`. An empty Counter gives an empty dictionary by itself.
=== solution
from collections import Counter, defaultdict

def learn(words: list[str]) -> dict[str, Counter]:
    follows = defaultdict(Counter)
    for now, then in zip(words, words[1:]):
        follows[now][then] += 1
    return follows

def next_probs(model: dict[str, Counter], word: str) -> dict[str, float]:
    counts = model.get(word, Counter())
    total = sum(counts.values())
    return {w: n / total for w, n in counts.items()}
```

## What you have now

A working language model. Its weakness is its memory: it looks back exactly **one** word. After *on the*, it no longer knows that someone is sitting on something. You will improve that in lesson 6.

For now it can only say what is likely. To write text it must **choose**, and that is where the well-known settings come in.

```play What comes next?
select word = the, cat, on, sat, bird :: After the word
===
from counts import learn, next_probs
from corpus import WORDS
import view
p = next_probs(learn(WORDS), word)
view.bars(sorted(((w, v, f"{v:.0%}") for w, v in p.items()), key=lambda r: -r[1])[:8], f"After “{word}”")
```
