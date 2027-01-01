---
title: Recommendations
level: Small
summary: Build what is behind "you might also like". You find out what a reader enjoys, offer something fitting without being boring, welcome newcomers, and test whether any of it works.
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

## What you will build

A small online magazine with 24 articles and 80 readers needs a box that says "you might also like". You build the program that fills it: five suggestions for every visitor, even for people it has never seen.

## Before you start

You need lists, dictionaries and functions. Each article is already described by an [[embedding]], a list of numbers for its meaning. **Support message sorter** introduces those. In short: similar articles have similar numbers, and the dot product measures how similar.

## How the lessons connect

1. **Use the texts.** Describe a reader by what they have read (lesson 1), find articles nearby (lesson 2), and avoid five that are nearly the same (lesson 3).
2. **Use the crowd.** See what others read together (lesson 4), and what to show somebody new (lesson 5).
3. **A side step.** The same numbers also reveal what does **not** belong (lesson 6).
4. **Combine and test.** Make one list out of all ideas (lesson 7), measure it on the past (lesson 8), and give it a command line (lesson 9).

## Why this matters at work

Shops, news sites, music and video services all depend on recommendations. The same method finds similar support tickets, duplicate listings and unusual payments.

In a team that runs such a system, ask what it is built to increase. If only clicks count, loud headlines win and readers are disappointed. Good teams also look at whether people finish reading, and whether they come back.

## In production

With millions of articles, the work is divided into two stages. A fast search collects a few hundred candidates, and a slower model puts them in order. Some teams calculate the lists every night, which is cheap. Others do it at the moment of the visit, and can react to the last click.

What goes wrong most often:

- **One click by accident, and the page shows nothing else.** Without variety and forgetting, the list gets stuck.
- **Newcomers see an empty or strange page.** Someone forgot to plan for people without a history.
- **The test only rewards what is popular already.** The numbers rise while the readers leave.
