---
title: Recommendations
level: Small
summary: "You might also like": the other big use of embeddings. Suggest articles, keep the list varied, help newcomers, and catch what does not belong.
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

## Where you meet it

- **Shops, news, music, video**: most of what people click there was suggested to them.
- **Inside other AI products**: "similar tickets", "people who asked this also asked", spotting a strange payment, finding double entries. The same few functions.

## If you join a team that uses it

Ask which number they optimise. Clicks reward headlines that disappoint, so good teams also watch what people finish and whether they return. Then ask about the *cold start*: what does somebody see who came a minute ago?
