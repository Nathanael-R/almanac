---
title: Dataset engineering
part: Adapting models
minutes: 17
summary: Collect, clean, label and synthesise data. A few hundred excellent examples beat a million careless ones.
book: 8:363-403
terms: dataset data quality coverage synthesis annotation deduplicate curation
---
## Data is the durable part

Models are replaced every few months. A clean set of your own inputs and correct outputs keeps its value: it evaluates the next model, supplies examples for prompts, and trains a small model when you need one.

Three questions about any dataset:

- **Quality**: is each example correct, consistent and in the right format?
- **Coverage**: does it include the variety of real use, including awkward cases?
- **Quantity**: is there enough? This comes last.

## Collect

Your own logs, with consent, are the best source, because they match real use. After that come experts, existing documents, public datasets (read the licence) and generated data.

## Label

Write a guideline before anyone labels. Have two people label the same 50 items and compare. Every disagreement reveals an unclear rule. Fix the rule, not the person.

## Generate

A strong model can produce examples, but ask it for 1,000 support questions and you will get 50 ideas, twenty times each. Force variety by listing dimensions and combining them.

```python run Plan variety before generating
from itertools import product
import random
random.seed(3)
who = ["new employee", "manager", "contractor"]
topic = ["leave", "equipment", "training budget", "deployments"]
style = ["one vague phrase", "angry", "two questions at once", "polite with a typo"]
answerable = [True, True, True, False]
plan = list(product(who, topic, style, answerable))
print(len(plan), "combinations")
for w, t, s, a in random.sample(plan, 4):
    print(f"Write a question from a {w} about {t}. Style: {s}. The handbook {'answers' if a else 'does not answer'} it.")
```

Then filter: check by code, by a judge and by reading a sample. Expect to discard a lot. Training only on generated text narrows a model over time, so keep real data in the mix. Check whether the provider's terms allow you to train on its outputs.

## Clean

```exercise Find near duplicates
Two texts are near duplicates when the Jaccard similarity of their sets of three-word shingles is at least `threshold`. Return index pairs `(i, j)` with `i < j`. Compare in lower case. Treat texts under three words as one shingle.
=== starter
def near_duplicates(texts, threshold=0.6):
    return []

texts = [
    "How many days of annual leave do I get",
    "how many days of annual leave do I get please",
    "When are production updates deployed",
]
print(near_duplicates(texts))
=== check
Finds the pair :: near_duplicates(texts) == [(0, 1)]
Exact copies always match :: near_duplicates(["a b c d", "A B C D"], 1.0) == [(0, 1)]
Unrelated texts do not :: near_duplicates(["a b c", "d e f"]) == []
Short texts work :: near_duplicates(["hi", "HI"]) == [(0, 1)]
=== hint
Make a set of `tuple(words[i:i+3])`. Jaccard is the size of the intersection divided by the size of the union. `max(1, len(words) - 2)` handles short texts.
=== solution
from itertools import combinations

def shingles(text):
    w = text.lower().split()
    return {tuple(w[i:i + 3]) for i in range(max(1, len(w) - 2))}

def near_duplicates(texts, threshold=0.6):
    sets = [shingles(t) for t in texts]
    return [(i, j) for i, j in combinations(range(len(sets)), 2)
            if len(sets[i] & sets[j]) / len(sets[i] | sets[j]) >= threshold]

texts = [
    "How many days of annual leave do I get",
    "how many days of annual leave do I get please",
    "When are production updates deployed",
]
print(near_duplicates(texts))
```

Comparing every pair is too slow for millions of texts. MinHash finds likely pairs first. Remove duplicates **before** splitting into train and test, or copies will leak across.

Also strip personal data, fix encoding, drop empty and cut-off examples, and use exactly the chat format the model expects.

```note production Version it
Give every dataset a version, a description of where it came from, and a changelog. "Which data trained this model?" must have an answer, for debugging and for auditors.
```

## From raw logs to a training file

```flow Each step removes something
50,000 conversations -> Consent and region | 38,000 -> Personal data masked | 38,000 -> Duplicates out | 21,000 -> Quality filter | 6,000 -> Balanced by topic | 2,400 -> Checked by hand | 2,250
```

The numbers are an example, but the shape is typical: about 5% survives. If you keep 80%, your filters are asleep. Save the count after every step. When a model behaves oddly, this funnel is the first place to look.

## A guideline that people can follow

Bad: "Mark helpful answers." Good:

```text
Label SOLVED if the customer could act without writing again.
- An answer that says "we can't do that" and explains the alternative is SOLVED.
- An answer that is right but misses one of two questions is NOT SOLVED.
- If you would need to look up company policy to decide, label UNSURE. Do not guess.
Examples: … (three of each, including the hard ones)
```

Then have two people label the same 50. Discuss every difference, change the text, and repeat with 50 new ones. Two rounds usually lift agreement from around 70% to over 90%. The guideline that results is also the best judge prompt you will ever write.

## Label where it teaches the most

```python run Random labels against uncertain labels
import numpy as np
rng = np.random.default_rng(0)
def world(n):
    X = rng.normal(size=(n, 2)); return X, (X @ np.array([1.0, 0.6]) + 0.1 > 0).astype(float)
def train(X, y):
    w, b = np.zeros(2), 0.0
    for _ in range(120):
        p = 1 / (1 + np.exp(-(X @ w + b))); w -= 1.5 * X.T @ (p - y) / len(y); b -= 1.5 * np.mean(p - y)
    return w, b
Xt, yt = world(2000)
acc = lambda m: np.mean(((Xt @ m[0] + m[1]) > 0) == yt)
scores = {"random": [], "uncertain": []}
for _ in range(20):
    X, y = world(1000)
    for how in scores:
        have = list(range(10))
        for _ in range(4):
            w, b = train(X[have], y[have])
            doubt = np.abs(X @ w + b); doubt[have] = 9e9
            have += list(np.argsort(doubt)[:10]) if how == "uncertain" else list(rng.choice(np.setdiff1d(range(1000), have), 10, replace=False))
        scores[how].append(acc(train(X[have], y[have])))
for how, s in scores.items(): print(f"{how:9s} 50 labels -> accuracy {np.mean(s):.1%}")
```

The gap looks small until you count mistakes: they fall by about half for the same labelling work. On harder tasks the gain is often larger, and sometimes there is none, so test it.

**Active learning**: let the current model show you what it finds hardest, and label that. Mix in some random cases as well, or your data only describes the borders.

## Generate from real seeds

Asking a model for "customer questions" produces polite, average ones. Better recipes:

1. **From documents:** "Here is a paragraph. Write a question this answers, as someone who does not know the document's vocabulary."
2. **From real cases:** take a real message and vary the product, mood, language or length.
3. **Backwards:** start with a good answer and generate the question.
4. **Make it harder:** "Add a condition, so that two paragraphs are needed."
5. **Deliberate failures:** for training judges and preferences, ask for an answer with exactly one specific error.

Afterwards compare generated with real inputs: length, vocabulary, mistakes in spelling, share of unclear ones. If a simple classifier can tell the two apart easily, your model will notice too.

## Personal data

Find it with patterns (emails, phone numbers, card numbers) *and* a model for names and addresses, then replace consistently: the same person becomes `[PERSON_1]` throughout one conversation, so the text still makes sense. Test the masker itself: take 200 texts, count what it missed, and write that number in the dataset's description. "Anonymous" is a strong legal word. Masked text is usually *pseudonymous*, and the rules still apply.

## The dataset card

One page: purpose, sources and permission, dates, the funnel with counts, label guideline and agreement, known gaps ("hardly any Portuguese"), masking and its error rate, version, owner, and who may use it for what. Future you will be grateful.

```quiz
Q: You generated 5,000 questions with one prompt and they all feel the same. What do you do?
- Raise the temperature
+ Define dimensions such as persona, topic and style, and combine them
- Generate 50,000
> Variety has to be planned. A single prompt keeps returning to the same few ideas.

Q: When should you remove duplicates?
+ Before the train and test split
- After the split
- Only in the training set
> If you split first, near copies can land on both sides and inflate the test score.

Q: Two people label the same 50 items and agree on 68%. What is the next step?
- Hire better people
+ Discuss the differences and make the guideline clearer
- Take the majority and go on
> Low agreement nearly always means that the rule is unclear. No model can learn a rule its teachers do not share.

Q: You keep 85% of raw logs for training. What does this suggest?
+ The filters are probably too weak
- The logs are excellent
- The dataset is too large
> Raw logs are full of repeats, noise and poor answers. Look at a random sample of what you kept.
```
