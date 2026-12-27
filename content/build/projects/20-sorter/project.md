---
title: Support message sorter
level: Small
summary: Route incoming support messages to the right team without reaching for a giant LLM. It is fast, nearly free to run, and one of the sharpest lessons in knowing when a lightweight model beats a frontier one.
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

## Where you see this in real products

Not every text problem deserves a multi-second, expensive generative call. Fast embedding-based classifiers sit at the front door of huge numbers of production systems:

- **Triage and model routing.** Companies route support tickets to billing or technical teams, direct user queries to specialized prompts, and send routine questions to small cheap models while reserving frontier models only for low-confidence edge cases (a cascade).
- **Trust, safety, and spam filtering.** Platforms screening millions of comments, listings, or emails a day rely on compact classifiers because calling a full LLM on every message would blow past both latency and cost budgets.
- **Intent detection.** Chatbots and voice assistants classify what a user is trying to do in milliseconds before deciding which workflow or tool to wake up.

## What to look for on an engineering team

In real codebases, this pattern shows up as `scikit-learn`, `LogisticRegression`, `SetFit`, or an embedding lookup, or, when a team built quickly, a prompt that ends with "reply with a single category name." When you inherit a classifier, ask to see two things: the [[confusion-matrix]] (so you know *which* classes get mixed up, not just overall accuracy) and the date the labeled dataset was collected. Every time a company ships a new product or policy, brand-new message types arrive that an older sorter has never seen and will silently misfile.

## Production stack, trade-offs, and what blows up

The pure-Python nearest-neighbour classifier you build here runs over a small in-memory list; in production, teams ship `scikit-learn` or `SetFit` heads on top of compact embeddings (`bge-small`, `text-embedding-3-small`), fine-tuned `DeBERTa`/`ModernBERT` encoders, or a two-tier cascade that escalates uncertain tickets to a fast LLM (`gpt-4o-mini`, `Claude Haiku`). The trade-off is latency and cost versus flexibility: a local encoder classifies in under 10 ms for fractions of a cent per thousand messages, while an LLM handles newly invented categories on day one without retraining.

- **Shipping without an explicit "uncertain / escalate" threshold:** out-of-distribution messages get forced into the nearest known bucket, routing legal threats or security reports to billing support.
- **Calibrating thresholds on overall accuracy instead of per-class precision:** a 94% accurate sorter can still misroute 50% of rare, high-severity classes, creating silent SLA breaches.
- **Upgrading the embedding model without re-embedding stored exemplars:** mixing vectors from two different models makes cosine similarity meaningless, collapsing routing quality overnight with zero exceptions thrown.
