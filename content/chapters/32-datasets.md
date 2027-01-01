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

Base models are replaced every few months, and prompts that felt clever in spring often look clumsy by autumn. A clean, well-curated set of your own real inputs and verified outputs is the one asset that holds its value across every generation of models: it evaluates tomorrow's model in ten minutes, supplies grounded few-shot examples for your prompts, and trains a fast, cheap specialist model whenever latency or cost demands one.

Whenever you inspect or build a dataset, judge it in this strict order, even though most teams instinctively invert it and chase volume first:

- **Quality**: is every example genuinely correct, consistent with your rules, and formatted cleanly? A few hundred sharp examples routinely outperform a million sloppy ones.
- **Coverage**: does the set reflect the full messiness of real production use, including typos, ambiguous questions, refusals, and awkward edge cases?
- **Quantity**: do you have enough examples to learn or measure reliably? Volume only helps once quality and coverage are already solid.

## Collect

If good data is worth so much, where does it come from?

Your own production logs (collected with proper user consent) are almost always the strongest starting point, because nothing beats the actual vocabulary, shortcuts, and surprises of your real users. Where logs are thin or you are building a brand-new feature, fill the gaps with domain experts, existing internal documents and tickets, carefully checked public datasets (always read the licence before training a commercial model on them), and targeted synthetic examples for rare slices.

```note contexttrace Turning human corrections into golden datasets
In Almanac's projects, datasets grow directly out of daily human judgement rather than one-off scrapes. **Sorter**'s `feedback.py` (`Examples.add`) records every agent correction alongside who made it so the next incoming ticket immediately benefits. **SQL analyst**'s `verified.py` (`Verified.add` and `Verified.find`) saves finance-checked definitions (like what counts as revenue) so trusted queries answer repeat questions and double as eval pairs. And **Eval lab**'s `suitefile.py` (`load_suite` and `dump_suite`) stores cases as one-JSON-per-line files so domain experts can append edge cases without touching Python.
```

## From raw logs to a training file

What you have collected is raw material. Most of it will not survive, and that is as it should be.

People who have never curated a dataset are often surprised by how little raw data survives a serious cleaning pipeline. A realistic funnel from production logs to a clean fine-tuning file looks something like this:

```flow Each step removes something
50,000 conversations -> Consent and region | 38,000 -> Personal data masked | 38,000 -> Duplicates out | 21,000 -> Quality filter | 6,000 -> Balanced by topic | 2,400 -> Checked by hand | 2,250
```

Those exact counts are illustrative, but the shape is typical across production teams: roughly 5% survives to the final file. If your pipeline keeps 80% of raw logs, your filters are almost certainly asleep. Record the surviving count (and a few dropped examples) after every single stage. When a trained model later refuses weird queries or repeats one topic endlessly, this funnel is the first place you will look.

## Clean

Two of those steps need a closer look. The first is removing the duplicates.

Raw logs and scraped text are full of subtle clutter: repeated FAQ questions, retried webhook payloads, templated greetings, and near-identical tickets that differ only by a trailing `"please"`. Leaving near-duplicates in a dataset biases training toward repetitive phrasing and silently inflates test scores. Build a simple shingle-based detector first to see how near-duplicate matching works in practice:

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

Pairwise comparison works cleanly for a few thousand rows, but it slows to a crawl at millions of texts; at scale, teams use MinHash and locality-sensitive hashing to find likely duplicate pairs in near-linear time. Most importantly, **always deduplicate before splitting into train and test**. If you split first, near-copies land on both sides of the boundary and your test score measures memorisation instead of generalisation.

Once duplicates are out, finish the unglamorous hygiene pass: mask personal data, repair broken UTF-8 encoding, drop empty or truncated responses, and normalise every example to the exact chat template and role structure your target model expects.

```note pitfall Splitting before deduplication fakes a 15-point win
Production logs routinely hold 20–40% near-duplicates from template forms, retried requests, and recurring FAQs. If you run a train/test split before fuzzy deduplication (MinHash/LSH or embedding clustering), near-identical examples land on both sides of the split. Your fine-tuned checkpoint memorises the phrasing and celebrates 94% on the test set, then collapses to 76% on genuinely unseen customer tickets the morning it goes live.
```

```note production Version it
Give every dataset an immutable version, a record of where its rows came from, and a short changelog. When a fine-tuned model starts behaving oddly, or an auditor asks what went into it, "which exact data trained this checkpoint?" must have an immediate, unambiguous answer.
```

## Personal data

The second step that needs care is masking personal data.

Scrubbing personal data reliably takes two layers working together. Deterministic patterns catch structured identifiers like email addresses, phone numbers, and card numbers, while a named-entity model catches free-text names, street addresses, and organisations. Replace matches consistently within each conversation, turning every mention of the same person into `[PERSON_1]`, so multi-turn references still read coherently instead of collapsing into unreadable `[REDACTED]` soup.

Never assume a masker works just because it ran without errors. Audit the masker itself: pull 200 raw conversations, check what slipped through by hand, and publish that measured miss rate right inside your dataset documentation. Keep legal terminology straight as well: `"anonymous"` sets a high legal bar, and masked conversation logs are usually still *pseudonymous*, meaning privacy, retention, and deletion rules still apply.

## Label

The data is clean. For many tasks, somebody must now write down what the *right* result would have been.

Skipping a written labelling guideline is the quickest way to waste weeks of human effort. Without explicit rules, two thoughtful engineers looking at the exact same assistant reply will silently apply completely different standards of "good enough".

Write a clear, concrete rubric before anyone labels a single row. Then run a short calibration round: have two people independently label the same 50 items and sit down to compare every disagreement. Nearly every split reveals an ambiguous corner of the rule rather than a careless reviewer. Fix the guideline, not the person, because no model can learn a boundary that its human teachers do not agree on.

## A guideline that people can follow

So what does such a written rule look like?

Vague instructions like `"Mark helpful answers"` guarantee noisy labels. A strong rubric defines concrete decision boundaries, handles tricky edge cases explicitly, and gives labellers a safe escape hatch when information is missing:

```text
Label SOLVED if the customer could act without writing again.
- An answer that says "we can't do that" and explains the alternative is SOLVED.
- An answer that is right but misses one of two questions is NOT SOLVED.
- If you would need to look up company policy to decide, label UNSURE. Do not guess.
Examples: … (three of each, including the hard ones)
```

Once you have a first draft, have two reviewers label the same 50 examples independently, talk through every single disagreement, sharpen the wording, and test again on 50 fresh rows. Two short rounds usually lift agreement from around 70% to over 90%. There is a hidden bonus too: the crisp guideline that survives two rounds of human debate is almost always the strongest LLM-judge prompt you will ever write.

## Label where it teaches the most

With a good guideline, labelling works. It is still slow, so choose carefully what you label.

Expert human time is usually the scarcest resource in dataset work, yet most teams spend it labelling randomly sampled examples, the vast majority of which are easy cases the model already handles easily. Focusing your labelling budget on the cases where your current model is least certain can buy more accuracy per hour. The program compares the two ways, with 50 labels each. You do not need to follow the training code. Look at the line with `argsort`: it picks the ten examples about which the model has the most doubt:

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

From 97.0% to 98.6% does not sound like much, until you look at the errors, which fall from 3.0% to 1.4%: mistakes drop by roughly half for the exact same number of human labels. On richer real-world tasks the payoff can be even larger, though occasionally uncertainty sampling picks up noisy or unlabelable junk instead, so always verify the gain on a held-out validation set.

This loop is **active learning**: let the current model point to the borderline examples it finds hardest, and spend your human review there. Always mix in a steady slice of purely random examples alongside the uncertain ones, otherwise your labelled dataset only ever describes the boundaries and goes blind to shifts elsewhere.

## Generate

Sometimes there are simply not enough real examples, above all of the rare cases. Then a model can write some.

Frontier models can help you bootstrap training and evaluation data quickly, especially for rare edge cases. The catch is that naive generation suffers from severe repetition: ask a model for 1,000 customer support questions and you will receive roughly 50 polite variations repeated twenty times each. To get realistic diversity, plan your axes of variation explicitly and sample across their combinations:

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

Generating candidates is the easy part; ruthless filtering is what makes synthetic data safe to use. Run deterministic code checks first, pass survivors through a judge model, and always read a random sample yourself. Expect to throw away a large fraction. Never train exclusively on synthetic loops, which gradually narrows vocabulary and flattens edge-case judgement; keep real human examples anchored in the mix, and verify that your model provider's terms actually permit training on its outputs.

## Generate from real seeds

A plan gives you variety. It does not yet give you the sound of real people.

Prompting a model from scratch for `"customer questions"` reliably yields polite, grammatically spotless, unrealistically average text. Anchoring generation in real artifacts produces much tougher, more realistic training data:

1. **From source documents:** `"Here is a policy paragraph. Write a realistic question it answers, from someone who does not know our internal jargon."`
2. **From real tickets:** start with an actual user message and systematically vary the product, mood, language, or length while preserving realistic messiness.
3. **Backwards from answers:** take a verified, high-quality response and generate the messy user prompts that would plausibly lead to it.
4. **Add friction:** `"Add a second constraint so the answer now requires combining two separate policy sections."`
5. **Deliberate failures:** when building judge sets or preference pairs, ask for a plausible-sounding response containing exactly one specific factual or policy error.

After generating a batch, compare your synthetic inputs directly against real production logs across length, vocabulary, spelling mistakes, and the share of underspecified questions. A handy sanity check: train a tiny classifier to tell synthetic rows from real ones. If it separates them easily, your synthetic data has obvious giveaways that your model will pick up on too.

## The dataset card

Your data set is finished. In half a year, nobody will remember how it came about, including you.

Before anyone trains on or evaluates against a dataset, capture its story on a single readable page: its intended purpose, data sources and user permissions, collection dates, the cleaning funnel with counts at every step, the labelling guideline and measured annotator agreement, known coverage gaps (such as `"almost no Portuguese examples"`), PII masking method and audited miss rate, version number, owner, and explicit rules on who may use it for what. It takes an hour to write while the work is fresh, and future you (plus every teammate who inherits the system) will be deeply grateful.

## What to remember

- Quality comes first, then coverage, then quantity.
- Expect to keep only a small part of the raw data, and count what is lost at each step.
- Remove duplicates *before* you divide into training and test.
- If two people label differently, repair the guideline and not the people.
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
