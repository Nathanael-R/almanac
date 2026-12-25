---
title: Recommendations
level: Small
summary: Build the engine behind "you might also like": represent a reader's taste with embeddings, balance relevance with variety, welcome brand-new visitors, and spot items that do not belong.
teaches: User profiles, similarity, diversity, co-occurrence, cold start, anomaly detection, offline evaluation
milestones: The parts that do the work :: Each idea behind a recommendation, on its own | The working program :: Suggestions for anybody, with a number that says how good they are
run: python run.py
---
```play Be a reader
look :: Pick a few articles. Then turn variety up and watch the list open.
select first = b1, a1, c2, e1, f1 :: You read first
select last = c1, f2, d1, a2, b4 :: You read last
pick variety = 1:Only the closest, 0.6:Balanced, 0.2:Very mixed :: The list is
===
import view
from library import TITLES, VECTORS
from taste import taste
from nearest import nearest
from variety import mix
h = [first, last]; near = nearest(taste(h, VECTORS), VECTORS, h, 12); ids = mix(near, VECTORS, 5, variety)
view.say("You read: " + ", then ".join(TITLES[i] for i in h)); score = dict(near)
view.bars([(TITLES[i], score[i], f"{score[i]:.2f}") for i in ids], "For you")
```

## Where you see this in real products

Embeddings power far more than chat search. Ranking items by vector similarity and co-occurrence is one of the highest-leverage patterns in modern software:

- **Feeds, storefronts, and media.** Whether someone is browsing news articles, shopping for shoes, queuing songs, or watching short videos, most of what they open comes from a recommendation pipeline combining user taste, diversity rules, and popularity signals.
- **Hidden helpers inside everyday AI apps.** Features like "similar support tickets," "people who read this policy also checked," near-duplicate listing detection, and flagging an unusual expense all rely on the exact same geometry: turning items into vectors, measuring distance, and spotting outliers.

## What to look for on an engineering team

Start by asking **which metric the ranking system actually optimizes**. Pure click-through rate rewards sensational headlines that leave readers disappointed, so mature teams pair clicks with deeper signals like completion time, saves, and seven-day retention. Next, ask how they handle the **cold start** problem: what does a brand-new user see five seconds after signing up, and how does a newly published item get a fair shot before it has any interaction history? Finally, check how offline test scores compare against live A/B experiments, because diversity and novelty rarely show up in simple hit-rate numbers alone.

## Production stack, trade-offs, and what blows up

The pure-Python taste vector and diversity reranker you build here represent the exact two-stage funnel behind modern feeds; in production, teams separate fast candidate generation (`FAISS`, `ScaNN`, `Vespa`, or two-tower models on `Redis`/`Qdrant`) from heavy feature-rich rerankers (`LightGBM`, `XGBoost`, or neural rankers) fed by a feature store like `Feast`. The trade-off is freshness versus compute: precomputing nightly top-N lists is cheap and sub-10 ms at read time, whereas real-time session reranking reacts to the item a user clicked five seconds ago at higher infrastructure cost.

- **Skipping diversity reranking and recency decay:** a single accidental click locks the feed into ten near-duplicate items forever, collapsing engagement and turning users away.
- **Leaving cold-start users or brand-new items without a popularity/exploration fallback:** new signups see empty or bizarre screens, and fresh catalog items never accumulate the clicks needed to enter co-occurrence tables.
- **Evaluating only on offline historical clicks:** feedback loops reward already-popular items, causing silent popularity collapse where offline hit-rate rises while live retention drops.
