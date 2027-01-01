---
title: Machine learning you still need
part: Foundations
minutes: 14
summary: Splits, leakage, metrics and baselines. These ideas return in every evaluation you run.
book: 3:125-134
terms: metrics evaluation precision recall classification overfitting
---
"Our model is 99% accurate." It sounds like the end of a discussion, and it should be the start of one. Accurate on which cases? Had it seen them before? What would a coin have scored? People in machine learning have asked such questions for decades, and the same questions apply to every prompt you will ever write.

After this chapter you can:

- split your data so that a score means something
- spot leakage, which makes a bad model look brilliant
- choose a metric that matches what mistakes cost
- tell when a small, classic model beats a large language model

You need the ideas of a percentage and an average from [the maths chapter](#/c/maths-you-use). You will train two small models here, both in your browser.

## Learning is generalising

Imagine a pupil who learns last year's exam by heart. Give them that exam again and they score 100%. Give them a new one and they fail. The first score told you nothing about what they understand.

A model can do the same. It is useful only if it **generalises**, which means that it does well on cases it has never seen. The only way to find out is to keep some cases away from it. So you divide your data into three parts:

- **Training data**: what the model learns from.
- **Validation data**: what you use to choose between versions. "Is a larger model better here?"
- **Test data**: what you look at once, at the end, to report an honest number.

Why three parts and not two? Because choosing is learning as well. If you try fifty versions and keep the best one on the validation data, you have partly picked the version that was lucky on exactly those cases. The test data has not been part of any choice, so it cannot flatter you.

This applies to prompts too. If you tune a prompt against 30 examples until all of them pass, you have fitted the prompt to 30 examples. Keep a set that you never look at while tuning.

```note pitfall Tuning on the test set
Every time you look at the test score and change something, the test set becomes a validation set. Teams do this for weeks and then wonder why production is worse.
```

## Bias, variance, and reading two numbers

The split gives you two numbers: the error on the data the model learned from, and the error on data it has not seen. Together they tell you what is wrong, and that decides what to do next.

| Training error | Held-back error | Diagnosis | What to try |
|---|---|---|---|
| High | High | **Underfitting**: too simple, or the inputs lack the information | Better inputs, larger model, train longer |
| Low | High | **Overfitting**: memorised | More or cleaner data, smaller model, stop earlier |
| Low | Low | Healthy | Check for leakage before celebrating |
| High | Low | Suspicious | Your split or your metric is probably broken |

The two words in bold are worth remembering. A model that **underfits** is too simple for the job, like a straight line through a curve. A model that **overfits** follows every accident in its training data, like the pupil with the exam.

You can watch it happen. The program below has 14 points that lie roughly on a wave. It fits five curves to them. `degree` says how flexible a curve may be: degree 1 is a straight line, and degree 9 can bend many times. Which one will be best on 500 new points?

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

Read the two columns from top to bottom. The training error only ever falls, because a more flexible curve can always get closer to the points it knows. The error on new data falls at first, and then explodes: degree 9 passes neatly by the 14 points and shoots off wildly in between. The best is degree 3, in the middle.

Validation data exists to find that turning point. If you had looked at the training error alone, you would have chosen the worst curve of all.

## Leakage: the silent cheat

A held-back test helps only if it is really held back. **Leakage** means that information slips into training or evaluation that would not be there in real use. The score rises, everybody is pleased, and the model fails in production.

Take a shop that predicts which customers will leave. The data has one row per month and customer, and somebody splits the rows at random. Now Ada's March is in the training data and Ada's April is in the test. The model does not have to understand why customers leave. It only has to recognise Ada.

It is called silent because nothing breaks. These are the forms you will meet most:

| Example | What to do |
|---|---|
| The same customer appears in train and test | Split by customer, not by row |
| Predicting March with data that includes April | Split by time |
| Test questions written by reading the retrieved chunk | Write questions first, from user logs |
| Your eval set was on the public web | Assume the model has seen it. Make private cases |

A good habit follows: **when a score is surprisingly high, look for leakage before you celebrate.** Ask for every piece of input: would I have known this at the moment of the decision?

## Metrics match costs

Now the score itself. The obvious one is **accuracy**, the share of cases that are right. It misleads as soon as one class is rare. If 1% of payments are fraud, a program that always answers "no fraud" is 99% accurate, and worthless.

So look at the two ways of being wrong separately. Say the program raises 4 alarms, 3 of them are real fraud, and it overlooks 1 more case:

- **Precision** asks about the alarms: how many of them were right? 3 of 4, so 75%.
- **Recall** asks about the fraud: how much of it did we find? 3 of 4 cases, so 75%.

The two pull against each other. Raise an alarm for everything, and recall is 100% while precision is terrible. Raise one only when you are certain, and it is the other way round. What moves you between them is the **threshold**, the score above which you raise an alarm. Try it, and look for a threshold that gives you both:

```lab threshold
```

There is no such threshold, except when the two classes do not overlap. You have to choose, and the choice depends on what each mistake costs.

**F1** puts the two numbers into one. It is high only when both are high. Write all three:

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

## Choosing among metrics

The previous section had fraud. Your problem will be another one, so start from the cost of a mistake and read off the metric:

| Situation | Metric |
|---|---|
| Classes about equal, errors cost the same | Accuracy |
| Missing one is terrible (fraud, safety) | Recall, at a precision people can live with |
| Each alarm costs someone time | Precision, at a fixed recall |
| Comparing models before choosing a threshold | Area under the precision–recall curve |
| Many classes, small ones matter | Macro F1: average over classes, not cases |
| Predicting a number | Mean absolute error; squared error if big misses are much worse |

Two of these need a word. **Macro F1** calculates F1 for each class and then averages, so that a class with 20 cases counts as much as one with 2,000. The **area under the precision–recall curve** judges all thresholds together, which helps when nobody has chosen one yet.

Whatever you choose, print the **confusion matrix** as well. It is a table with one row for each true class and one column for each predicted class. It shows *which* things are mixed up. "Refunds are being sent to Technical" is something you can fix. "F1 is 0.83" is not.

## Baselines first

You have a metric, and your model scores 83%. Is that good? You cannot know without something to compare it with, and that something is called a **baseline**. Good ones cost an hour or less:

- always answer with the commonest class
- a few keywords, or the search you already have
- last week's version
- a person doing the same task

If the commonest class makes up 80% of the cases, then 83% is nearly nothing. If two trained people agree with each other only 85% of the time, then 83% is nearly perfect. The number is the same, and the meaning is the opposite.

A baseline also protects you from needless work. Now and then the keywords win, and you can go home.

## When classic ML beats an LLM

A large language model can answer almost any question, and so it is tempting to use one for all of them. There are three cases in which a small, trained model is clearly better:

- **Tables of numbers**, such as prices, usage and risk. Here **gradient-boosted trees** usually win. They are many small decision trees, each one correcting the mistakes of those before it.
- **Very many cases with little time.** A small classifier costs almost nothing per call and answers in about a millisecond.
- **A probability you can rely on**, or a clear statement of how much each input counted.

The two kinds also work well together. Let a large model label a few thousand examples, check a sample by hand, and train a small classifier on them. The large model does the slow, expensive work once, and the small one does the daily work.

```note production Classic ML vs LLM cascades in production
Start with an LLM when shipping a brand-new classifier: it gets you live in a day and helps label 1,000–3,000 real examples. Once volume crosses tens of thousands of calls a day or latency must stay under 100 ms, train a small specialist (LightGBM/XGBoost for tabular features, or `scikit-learn` logistic regression / DeBERTa on text embeddings) running in ~1 ms at negligible cost. Keep the LLM as the escalation tier for borderline scores, giving you 80%+ cost savings without sacrificing accuracy on hard cases.
```

## A classifier on embeddings

If you learn one classic model as an AI engineer, let it be this one. A text's embedding goes in, and a class comes out.

You know the parts from [the maths chapter](#/c/maths-you-use). An embedding is a list of numbers that stands for the meaning of a text. The classifier learns one **weight** for each number, multiplies and adds up, and squeezes the sum into a value between 0 and 1. That method is called **logistic regression**. Learning means going downhill on the error, step by step.

In the program below, the embeddings are made up: 600 of them, where billing messages lean a little one way and technical messages the other. The model learns from 400 and is tested on 200.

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

The first line is the comparison with a baseline: 90.5% against 51.5% for guessing.

The last line is the more useful one. In 65% of the cases the model is sure, and there it is right 98.5% of the time. So let it decide those, and send the rest to a large model. This is called a **cascade**, and many systems save most of their cost with it.

```note contexttrace Embedding classifiers, cascades, and live feedback
In **Sorter**, `neighbours.py` classifies support tickets with `classify`, a weighted k-NN vote over embeddings that returns both a label and a confidence score. `cascade.py` (`cascade`) lets that cheap classifier settle confident tickets and escalates only scores below `line` to a stronger model, tracking combined spend. When agents correct a routing mistake, `feedback.py` (`Examples.add`) appends the labelled text to JSONL so the next call improves immediately without retraining. **Recommender** applies the same vector geometry in `nearest.py`, `variety.py` (`mix`), and `suggest.py`.
```

## Calibration: can you believe the score?

The cascade relies on the phrase "when the model is sure". That works only if the score means what it says. A classifier is **calibrated** if, among all the cases where it says 80%, about 80% are right.

You check it like this. Put the predictions into groups: those with a score between 50% and 60%, between 60% and 70%, and so on. In each group, compare the average score with the share that was right. If the group around 90% is right only 70% of the time, the model is overconfident, and a threshold of 0.9 will not deliver what it promises.

It is tempting to ask a language model: "How confident are you, from 0 to 100?" The number it gives is generally badly calibrated. It is text that sounds like a confidence. Measure it in the same way before you use it.

## Drift

Suppose you did everything right. The split is honest, the metric fits, the score is good. A year later the quality has sunk, and nobody has touched the model.

The world has moved. That is called **drift**, and it comes in two kinds:

- **The inputs change.** You launch a new product, and its name appears in no training example.
- **The meaning changes.** The word "corona" used to be a beer, and then it was not.

You find out by watching two things: the mix of inputs, and the mix of predictions. If "delivery" was 10% of all tickets for a year and is 30% this week, something has happened, either in the world or in your model. In addition, label a small sample by hand every month. That is the only way to see quality itself.

Prompts drift as well. They were tuned on last spring's users.

## What to remember

- A score on cases the model has seen says nothing. Hold data back, and look at the test set once.
- High error on both parts means the model is too simple. A gap between them means that it has memorised.
- If a score is surprisingly high, look for leakage.
- Choose the metric by what a mistake costs, and always compare with a baseline.
- Small trained models are cheap, quick and good at narrow tasks. Use a large one for what remains.

You have used a model that learns weights. In [the next chapter](#/c/neural-networks) you connect many of them and train the result yourself. To practise this one, build [the sorter](#/b/sorter), which uses a cascade.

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
