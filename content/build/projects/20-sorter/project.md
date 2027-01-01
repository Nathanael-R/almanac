---
title: Support message sorter
level: Small
summary: Send each support message to the right team. A small, fast program does the easy ones, and a large model does the hard ones. If both would only be guessing, a person takes over.
teaches: Embeddings, nearest neighbours, confusion matrix, thresholds, cascades
milestones: The parts that do the work :: It sorts a message and knows its weak spots | The working program :: It learns from corrections and tells you how good it is
run: python run.py
---
```play Sort a message
look :: Type something that has nothing to do with the shop, and compare the confidence.
text message = I was billed two times, please refund :: Message
pick sure = 0.6:Careful, 0:Never ask, 0.95:Very careful :: The sorter is
===
from neighbours import classify
from tickets import TRAIN, embed
import view
label, score = classify(embed(message), [(embed(t), l) for t, l in TRAIN])
view.figures([("Team", label if score >= sure else "ask the large model", "good" if score >= sure else "bad"), ("Confidence", f"{score:.2f}")])
```

## What you will build

A program that reads a support message and names the team that should get it: billing, access or bug. A program that chooses one of several categories is called a **classifier**. Yours knows how sure it is, and it says so when it does not know.

## Before you start

You need lists, dictionaries and functions. You do not need any mathematics beyond adding and multiplying. The **Tokenizer** and **Language model** projects are not required here.

## How the lessons connect

1. **Decide.** Compare a message with examples that somebody has sorted already (lesson 1).
2. **Look at the mistakes.** Find out which teams get the wrong mail (lesson 2).
3. **Ask for help when unsure.** Pass the hard messages to a larger model (lesson 3), and choose the limit between "sure" and "unsure" by what mistakes cost (lesson 4).
4. **Get better, and prove it.** Learn from corrections (lesson 5), and combine everything into a tool that measures itself (lesson 6).

## Why this matters at work

Sorting is everywhere: support tickets, spam, reviews that break the rules, and the question which model should answer a request. Many teams use a large language model for it out of habit. Often a small classifier does most of the work in a hundredth of the time and at a hundredth of the cost.

If you take over a classifier, ask two questions. Which categories does it confuse? And how old are its examples? New products bring new kinds of messages, and an old sorter files them wrongly without saying a word.

## In production

Teams use `scikit-learn` or SetFit on top of small embedding models, or a prompt to a small language model. A local classifier is faster and cheaper. A language model needs no examples and understands a new category on the first day. Many systems combine both, as you will do.

What goes wrong most often:

- **There is no "I don't know".** Every message is forced into some category, even a legal threat.
- **Only the total is measured.** A sorter with 94% accuracy can still get half of the rare, urgent messages wrong.
- **The embedding model is replaced, but the stored examples are not.** Vectors from two models cannot be compared, and no error tells you.
