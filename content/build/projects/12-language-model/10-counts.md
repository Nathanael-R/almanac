---
title: Learn by counting
stage: The parts that do the work
file: counts.py
gives: A model that knows what usually comes next
prod: Speech recognition and spell checkers ran on counting models like this for decades. They're still handy when a model has to fit in a few megabytes.
deep: sampling#One token at a time | transformers#The problem attention solves
---
**What is a [[language-model]]?** Something that, given some text, says how likely each next token is. That is all. Write one token down, add it to the text, ask again, and you have a chatbot's core.

The simplest one counts. After *the*, how often did *cat* follow, and how often *dog*?

```build
=== task
`learn` counts, for each word, which words follow it. `next_probs` turns the counts for one word into probabilities that add up to 1. For a word it never saw, return an empty dictionary.
=== starter
from collections import Counter, defaultdict

def learn(words: list[str]) -> dict[str, Counter]:
    follows = defaultdict(Counter)
    return follows

def next_probs(model: dict[str, Counter], word: str) -> dict[str, float]:
    return dict(model[word])
=== lines
follows = :: This table is the model's **parameters**: everything it learned. Yours has about 80 numbers. Large models have hundreds of billions, but they too are only numbers fitted to text.
return dict(model[word]) :: Counts are not probabilities yet: divide each by the total. Note also that reading a missing key from a `defaultdict` silently *creates* it. `.get` does not.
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

```play What comes next?
select word = the, cat, on, sat, bird :: After the word
===
from counts import learn, next_probs
from corpus import WORDS
import view
p = next_probs(learn(WORDS), word)
view.bars(sorted(((w, v, f"{v:.0%}") for w, v in p.items()), key=lambda r: -r[1])[:8], f"After “{word}”")
```

It looks back **one** word. After *on the*, it does not know that something is being sat on. Looking back further by counting fails quickly, because most sequences of five words were never seen before. That is the problem [[attention]] solved.
