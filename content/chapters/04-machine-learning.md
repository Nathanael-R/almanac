---
title: Machine learning you still need
part: Foundations
minutes: 19
summary: Splits, leakage, metrics and baselines. These ideas return in every evaluation you run.
book: 3:125-134
terms: metrics evaluation precision recall classification overfitting
---
## Learning is generalising

A model that memorises its training examples is useless on new ones. So you hold data back.

- **Train**: what the model learns from.
- **Validation**: what you use to choose between versions.
- **Test**: what you look at once, at the end.

Prompting has the same trap. If you tune a prompt against 30 examples until all pass, you have overfitted to 30 examples. Keep a set you never look at while tuning.

## Leakage: the silent cheat

Leakage is when information that would not exist in real use slips into training or evaluation.

| Example | What to do |
|---|---|
| The same customer appears in train and test | Split by customer, not by row |
| Predicting March with data that includes April | Split by time |
| Test questions written by reading the retrieved chunk | Write questions first, from user logs |
| Your eval set was on the public web | Assume the model has seen it. Make private cases |

## Metrics match costs

Accuracy misleads when classes are unbalanced. If 1% of transactions are fraud, "never fraud" is 99% accurate and worthless.

```lab threshold
```

```exercise Precision, recall and F1
Given two lists of booleans, return `(precision, recall, f1)`. Return 0.0 instead of dividing by zero.
=== starter
def prf(predicted, actual):
    return (0.0, 0.0, 0.0)

print(prf([True, True, False, True], [True, False, False, True]))
=== check
Typical case :: [round(x, 3) for x in prf([True, True, False, True], [True, False, False, True])] == [0.667, 1.0, 0.8]
Nothing predicted :: prf([False, False], [True, False]) == (0.0, 0.0, 0.0)
Perfect :: prf([True, False], [True, False]) == (1.0, 1.0, 1.0)
=== hint
Count true positives, false positives and false negatives with `zip(predicted, actual)`. Precision is tp / (tp + fp). Recall is tp / (tp + fn).
=== solution
def prf(predicted, actual):
    tp = sum(p and a for p, a in zip(predicted, actual))
    fp = sum(p and not a for p, a in zip(predicted, actual))
    fn = sum(a and not p for p, a in zip(predicted, actual))
    precision = tp / (tp + fp) if tp + fp else 0.0
    recall = tp / (tp + fn) if tp + fn else 0.0
    f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0
    return (precision, recall, f1)

print(prf([True, True, False, True], [True, False, False, True]))
```

## Baselines first

Before celebrating a score, find out what something trivial gets: always the commonest class, keyword search, last week's model, a person. A score without a baseline is a number without a meaning.

## When classic ML beats an LLM

- Tabular data such as prices, usage and risk: gradient-boosted trees usually win.
- Very high volume with tight latency: a small classifier on top of embeddings costs almost nothing per call.
- You need a calibrated probability or a clear explanation of each feature's effect.

A strong pattern is to use a large model to label a few thousand examples, check a sample by hand, then train a small classifier for production.

```note pitfall Tuning on the test set
Every time you look at the test score and change something, the test set becomes a validation set. Teams do this for weeks and then wonder why production is worse.
```

## Bias, variance, and reading two numbers

Compare the error on training data with the error on held-back data.

| Training error | Held-back error | Diagnosis | What to try |
|---|---|---|---|
| High | High | **Underfitting**: too simple, or the inputs lack the information | Better inputs, larger model, train longer |
| Low | High | **Overfitting**: memorised | More or cleaner data, smaller model, stop earlier |
| Low | Low | Healthy | Check for leakage before celebrating |
| High | Low | Suspicious | Your split or your metric is probably broken |

```python run Watch overfitting happen
import numpy as np
rng = np.random.default_rng(3)
truth = lambda x: np.sin(3 * x)
x_train = rng.uniform(-1, 1, 14); y_train = truth(x_train) + rng.normal(scale=0.25, size=14)
x_new = rng.uniform(-1, 1, 500);  y_new = truth(x_new) + rng.normal(scale=0.25, size=500)
for degree in (1, 3, 5, 7, 9):
    fit = np.polynomial.Polynomial.fit(x_train, y_train, degree)
    err = lambda x, y: float(np.mean((fit(x) - y) ** 2))
    print(f"degree {degree:2d}: train {err(x_train, y_train):.3f}   new data {err(x_new, y_new):.3f}")
```

Training error only ever falls as the model grows. The error on new data falls, then rises. The turning point is what validation data is for.

## A classifier on embeddings

This is the most useful classic model for an AI engineer: a text's embedding goes in, a class comes out. It answers in about a millisecond after the embedding, costs almost nothing, and gives a score you can set a threshold on.

```python run Logistic regression in ten lines
import numpy as np
rng = np.random.default_rng(1)
# Pretend embeddings: billing messages lean one way, technical ones the other
direction = rng.normal(size=16); direction /= np.linalg.norm(direction)
y = rng.integers(0, 2, 600)
X = rng.normal(size=(600, 16)) + np.outer(y * 2 - 1, direction) * 1.3
Xtr, ytr, Xte, yte = X[:400], y[:400], X[400:], y[400:]

w, b = np.zeros(16), 0.0
for _ in range(300):
    p = 1 / (1 + np.exp(-(Xtr @ w + b)))
    w -= 0.3 * (Xtr.T @ (p - ytr) / len(ytr) + 0.01 * w)     # 0.01 * w keeps weights small
    b -= 0.3 * np.mean(p - ytr)

p = 1 / (1 + np.exp(-(Xte @ w + b)))
print(f"accuracy {np.mean((p > .5) == yte):.1%}, always guessing the commoner class {max(yte.mean(), 1 - yte.mean()):.1%}")
sure = np.maximum(p, 1 - p) > 0.9
print(f"when sure ({sure.mean():.0%} of cases): {np.mean((p[sure] > .5) == yte[sure]):.1%}")
```

The last line is a **cascade**: let the cheap model decide when it is sure, and send the rest to a large model. Many production systems save most of their cost this way.

```note production Classic ML vs LLM cascades in production
Start with an LLM when shipping a brand-new classifier: it gets you live in a day and helps label 1,000–3,000 real examples. Once volume crosses tens of thousands of calls a day or latency must stay under 100 ms, train a small specialist — LightGBM/XGBoost for tabular features, or `scikit-learn` logistic regression / DeBERTa on text embeddings — running in ~1 ms at negligible cost. Keep the LLM as the escalation tier for borderline scores, giving you 80%+ cost savings without sacrificing accuracy on hard cases.
```

```note contexttrace Embedding classifiers, cascades, and live feedback
In **Sorter**, `neighbours.py` classifies support tickets with `classify`—a weighted k-NN vote over embeddings that returns both a label and a confidence score. `cascade.py` (`cascade`) lets that cheap classifier settle confident tickets and escalates only scores below `line` to a stronger model, tracking combined spend. When agents correct a routing mistake, `feedback.py` (`Examples.add`) appends the labelled text to JSONL so the next call improves immediately without retraining. **Recommender** applies the same vector geometry in `nearest.py`, `variety.py` (`mix`), and `suggest.py`.
```

## Calibration: can you believe the score?

A classifier is calibrated if, among all cases where it says 80%, about 80% are right. Check by grouping predictions into ranges and comparing the average score in each with the share that was right. Thresholds only make business sense on calibrated scores. Asking a language model "how confident are you, from 0 to 100?" generally gives poorly calibrated numbers, so measure before you use them.

## Choosing among metrics

| Situation | Metric |
|---|---|
| Classes about equal, errors cost the same | Accuracy |
| Missing one is terrible (fraud, safety) | Recall, at a precision people can live with |
| Each alarm costs someone time | Precision, at a fixed recall |
| Comparing models before choosing a threshold | Area under the precision–recall curve |
| Many classes, small ones matter | Macro F1: average over classes, not cases |
| Predicting a number | Mean absolute error; squared error if big misses are much worse |

Whatever you choose, print the **confusion matrix** as well: rows for the truth, columns for the prediction. "Refunds are being sent to Technical" is something you can fix. "F1 is 0.83" is not.

## Drift

The world moves after you train. New products appear (inputs change), or the word "corona" begins to mean something else (the relation changes). You find out by watching the mix of inputs and of predictions, and by labelling a small sample every month. The same is true for prompts. They were tuned on last spring's users.

```quiz
Q: A model finds every fraudulent payment but half its alerts are wrong. Which is low?
+ Precision
- Recall
- Neither
> Recall is perfect because nothing is missed. Precision is 50% because half the alerts are false.

Q: You split chat logs randomly by message into train and test. What is the danger?
- None
+ Messages from one conversation land in both, so the test looks too easy
- The test set will be too hard
> Split by conversation or by user, so that nothing in the test set has a near copy in training.

Q: Training error is 1% and validation error is 19%. What helps most?
- A larger model
+ More varied data, or a simpler model
- Training longer
> The gap means memorising. Extra capacity or time makes it worse.

Q: A model's 90% confidence answers are right 70% of the time. What is wrong?
+ It is poorly calibrated
- It has low recall
- It is underfitting
> Scores and reality disagree, so a threshold based on the score will not deliver what it promises.
```
