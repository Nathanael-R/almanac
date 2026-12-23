---
title: Support message sorter
level: Small
summary: Send each message to the right team, without a large model. Small, fast, almost free, and the best first lesson in when not to use an LLM.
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

## Where you meet it

- **Routing**: tickets to teams, questions to the right prompt, easy requests to cheap models.
- **Moderation and spam**, where millions of messages a day make a large model too expensive.
- **Intent detection** in front of chat and voice assistants.

## If you join a team that uses it

Look for `scikit-learn`, `LogisticRegression`, `SetFit`, or a prompt that ends in "answer with one word". Ask for the [[confusion-matrix]] and for the date of the labelled data. If a new product launched since then, there is a whole kind of message the sorter has never seen.
