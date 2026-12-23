---
title: A model server
level: Expert
summary: What happens on the other side of the API? One expensive graphics card, many people, and a scheduler that decides who is served when. Build it, and prices, limits and slow days make sense.
teaches: Memory planning, continuous batching, quantization, speculative decoding
milestones: The parts that do the work :: You know what fits and who is served when | The working program :: A complete scheduler shares the memory and shows its limit
run: python run.py
brief: tune-and-serve
---
```play Serve eight people
look :: Compare the empty places. An empty place is a card you pay for and do not use.
select mode = continuous, one group at a time :: How requests share the card
pick slots = 3:3, 1:1, 8:8 :: Places on the card
===
from batching import run_batch
import view
jobs = [("Ada", 0, 3), ("Bo", 0, 12), ("Chen", 0, 4), ("Dina", 1, 3), ("Eli", 2, 6), ("Fay", 3, 2), ("Gus", 4, 5), ("Hana", 5, 3)]
r = run_batch(jobs, slots, continuous=mode == "continuous")
view.lanes([(f"Place {s + 1}", a, b, n) for n, s, a, b in r], title="Steps of the model")
wait = [a - next(j[1] for j in jobs if j[0] == n) for n, s, a, b in r]
view.figures([("All finished after", f"{max(b for *_, b in r)} steps"), ("Average wait", f"{sum(wait) / len(wait):.1f} steps", "good" if sum(wait) / len(wait) < 4 else "bad")])
```

## Where you meet it

- **vLLM, SGLang, TensorRT-LLM, TGI, llama.cpp**: all contain the parts you build here.
- **Behind every API you use.** Cheaper batch prices, "overloaded" errors and slow first tokens come from this scheduler.

## If you join a team that uses it

Look at two graphs: how full is the KV cache, and how long is the queue? If the queue grows while the cache is full, you need shorter contexts, a smaller format or another card. If the queue grows while the cache is *empty*, it is a setting. Then ask what a token costs, including the hours when the card does nothing.
