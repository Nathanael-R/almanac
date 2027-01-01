---
title: Dataset engineering
part: Adapting models
minutes: 12
summary: Collect, clean, label and synthesise data. A few hundred excellent examples beat a million careless ones.
book: 8:363-403
terms: dataset data quality coverage synthesis annotation deduplicate curation
---
Sooner or later, a prompt is not enough. You want to [train a model](#/c/fine-tuning) on your own examples, or you need a larger [set of test cases](#/c/evaluation). For both you need data, and everybody who has done it says the same: the training was a matter of an afternoon, and the data took the rest of the month. So we begin with the data.

After this chapter you can:

- turn raw conversations into a clean training file, and say what was lost on the way
- write a guideline that two people follow in the same way
- create artificial examples that do not all sound alike
- spend the time of your experts where it teaches the most

You need to know what [training and test sets](#/c/machine-learning) are.

## Data is the durable part

There is a new model every few months, and clever prompts soon get old. But a good collection of your own questions, with the right answers, keeps its value. You can use it to test the next model in ten minutes. You can take examples for your prompts from it. And you can train a small, cheap model with it.

Look at three things, in this order. Most people do it the other way round and begin with the amount:

- **Quality**: is each example really right, and does it follow your rules? A few hundred good ones are often better than a million bad ones.
- **Variety**: is everything in there that happens in real life? Typing mistakes, unclear questions, strange cases, and some to which the right answer is "no"?
- **Quantity**: do you have enough examples to learn or measure reliably? Volume only helps once quality and coverage are already solid.

## Collect

If good data is worth so much, where does it come from?

The best source is what your real users write, if they have agreed to that. Nobody can make up how people really ask. If you don't have that yet, there are others. Ask experts. Use old messages and documents. Look for public collections, but read first if you may use them. And for rare cases, you can have some made up.

```note contexttrace The best examples come from everyday work
You don't have to invent examples. In **Sorter**, each correction by a person is saved as a new example (`feedback.py`). In **SQL analyst**, questions that somebody has checked are used again (`verified.py`). In **Eval lab**, each question is one line in a file, so that people who don't write code can add some too (`suitefile.py`).
```

## From raw logs to a training file

What you have collected is raw material. Most of it will not survive, and that is as it should be.

Many people are surprised by how little is left after cleaning up. From what you collected to what you can use, it goes like this, for example:

```flow Each step removes something
50,000 conversations -> Consent and region | 38,000 -> Personal data masked | 38,000 -> Duplicates out | 21,000 -> Quality filter | 6,000 -> Balanced by topic | 2,400 -> Checked by hand | 2,250
```

Those exact counts are illustrative, but the shape is typical across production teams: roughly 5% survives to the final file. If your pipeline keeps 80% of raw logs, your filters are almost certainly asleep. Record the surviving count (and a few dropped examples) after every single stage. When a trained model later refuses weird queries or repeats one topic endlessly, this funnel is the first place you will look.

## Clean

Two of those steps need a closer look. The first is removing the duplicates.

In real messages, a lot is there several times. The same question comes again and again, or there is just a `"please"` at the end. If you leave it all in, the model learns mainly these sentences. And your test looks better than it is. So first find what is nearly the same:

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

Here, each text is compared with each other one. That works for a few thousand. For millions, there are faster ways, for example MinHash.

And now the most important part: **first remove the doubles, and then split into training and test**. Otherwise, nearly the same text is in both. Then you are testing if the model has a good memory, and not if it can do the job.

Then comes the boring part. Cover up private things. Repair broken characters. Throw out empty and cut-off answers. And bring everything into exactly the form that your model expects.

```note pitfall The same question in practice and in the exam
In real messages, many are nearly the same. If you split them into practice and exam without looking, some will be in both. Then the model already knows the answers. It gets 94%, and everybody is happy. With new customers, it is only 76%.

So first throw out what is the same or nearly the same, and **then** split.
```

```note production Give every collection a number
Give each version of your data a number. Write down where it came from and what has changed. And never change an old version. If a model behaves strangely later, you can find out at once which data it learned from.
```

## Personal data

The second step that needs care is masking personal data.

To cover up private things, you need two helpers. Simple rules find what always looks alike, such as email addresses and card numbers. A small model finds names and addresses in the middle of a text.

Use the same replacement for the same person, such as `[PERSON_1]`. Then you can still understand the conversation. If it says `[REDACTED]` everywhere, nobody knows any more who is who.

Check how well that works. Take 200 real conversations, and look for what was missed. Write this number down with your data.

One more thing about words. In law, `"anonymous"` means that nobody can ever find out who it was. Covering up names is usually not enough for that. So the rules for private data still apply.

## Label

The data is clean. For many tasks, somebody must now write down what the *right* result would have been.

Write down what "good" means before anybody starts to judge. Otherwise, two sensible people look at the same answer, and one says "good" and the other "bad". Then weeks of work are for nothing.

Then try it out. Two people judge the same 50 examples, each on their own. Afterwards, they talk about each one on which they don't agree. Usually, nobody was careless. The rule was unclear. So improve the rule. If people can't agree, a model can't learn it either.

## A guideline that people can follow

So what does such a written rule look like?

`"Mark helpful answers"` isn't enough, because everybody understands something different by it. Good rules say exactly where the line is, and what to do in difficult cases. And they have an extra box for "I can't tell":

```text
Label SOLVED if the customer could act without writing again.
- An answer that says "we can't do that" and explains the alternative is SOLVED.
- An answer that is right but misses one of two questions is NOT SOLVED.
- If you would need to look up company policy to decide, label UNSURE. Do not guess.
Examples: … (three of each, including the hard ones)
```

Let two people judge the same 50 examples. Talk about each difference, improve the rules, and do it again with 50 new ones. After two rounds, they usually agree in over 90% of cases, instead of in about 70%.

You get something extra for it. If people can follow these rules, a model often can too. So you already have a good prompt for your AI judge.

## Label where it teaches the most

With a good guideline, labelling works. It is still slow, so choose carefully what you label.

Experts have little time. So don't waste it on easy cases that the model can do already. Show them those it isn't sure about.

The program compares both ways, with 50 judged examples each. You don't have to understand the part with the training. Look at the line with `argsort`. It picks the ten examples with the most doubt:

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

From 97.0% to 98.6% doesn't sound like much. But look at the mistakes: there were 3.0%, and now there are 1.4%. That is about half, for the same amount of work. It doesn't always work so well. Sometimes the unclear cases are just rubbish. So check it with examples that you have kept aside.

This is called **active learning**. The model shows you what it finds hardest, and that is where you help it. But always add some examples picked at random. Otherwise, you only see the difficult cases, and don't notice if something changes elsewhere.

## Generate

Sometimes there are simply not enough real examples, above all of the rare cases. Then a model can write some.

You can also have a large model make up examples. That is quick, and good for rare cases. But it repeats itself. If you ask for 1,000 questions, you get about 50 different ones, twenty times each, and all of them polite. So decide yourself how they should differ, and mix that:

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

Having them made is easy. Sorting them out is the work. First let simple rules check them, then a model as a judge, and then read some yourself. You will throw away many of them.

Never use only made-up examples. Otherwise, the model gets more and more uniform. Always mix in real ones. And check if your provider allows its answers to be used for training.

## Generate from real seeds

A plan gives you variety. It does not yet give you the sound of real people.

If you just ask for `"customer questions"`, you get polite sentences without any mistakes. Nobody writes like that. It gets much better if you start with something real:

1. **From source documents:** `"Here is a policy paragraph. Write a realistic question it answers, from someone who does not know our internal jargon."`
2. **From real messages:** take one, and change the product, the mood or the language. Leave the mess in it.
3. **Backwards from answers:** take a verified, high-quality response and generate the messy user prompts that would plausibly lead to it.
4. **Add friction:** `"Add a second constraint so the answer now requires combining two separate policy sections."`
5. **With a mistake in it:** ask for an answer that sounds good, but has exactly one thing wrong. You need that to test a judge.

Then compare them with real messages. Are they about as long? Are there typing mistakes? Are some of them unclear? There is a good trick for that: train a tiny model to tell the two apart. If it finds that easy, they don't look real enough yet.

## The dataset card

Your data set is finished. In half a year, nobody will remember how it came about, including you.

Write one page about your data, while you still remember. What is it for? Where does it come from, and did people agree? What did you throw out? What were the rules for judging, and how often did people agree? What is missing, for example `"hardly any Portuguese"`? Who looks after it, and who may use it? That takes an hour. In six months, you will be glad to have it.

## What to remember

- Quality comes first, then coverage, then quantity.
- Expect to keep only a small part of the raw data, and count what is lost at each step.
- Remove duplicates *before* you divide into training and test.
- If two people judge differently, improve the rule, and not the people.
- Plan the variety of artificial examples, start from real ones, and throw away a lot.

The data is ready. [The next chapter](#/c/fine-tuning) trains a model with it, after asking whether you should. To prepare a data set yourself, build [the fine-tuning project](#/b/fine-tuning).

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
