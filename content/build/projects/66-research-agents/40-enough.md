---
title: When is it enough?
stage: The parts that do the work
file: stopping.py
gives: Research that ends, for a good reason
prod: Show the user which reason ended it. "I stopped because the budget was used up" and "I found nothing new" should lead to different decisions.
deep: agent-loop#Limits every loop needs | agent-loop#Autonomy is a dial
---
Research has no natural end. There is always another page. People stop when the last few brought nothing new. Agents need that rule in code, next to the hard limits.

```build
=== task
`new_facts` lists how many new facts each round brought. Return the reason to stop, or `None` to go on. In this order: `"budget"` if spent ≥ budget; `"rounds"` if there were `most` rounds; `"nothing new"` if the last two rounds **together** brought fewer than 2 new facts.
=== starter
def why_stop(new_facts: list[int], spent: float, budget: float, most: int = 10) -> str | None:
    if new_facts and new_facts[-1] == 0:
        return "nothing new"
    return None
=== lines
new_facts[-1] == 0 :: One empty round can be one bad search. Two weak rounds in a row are a pattern. This is the idea of **diminishing returns**: stop when the next round is not worth its price.
return None :: No limit on money or rounds. If each round brings just one tiny fact, this runs all night.
=== check
Goes on while it learns :: why_stop([5, 3], 1, 10) is None
One bad round is not the end :: why_stop([5, 0], 1, 10) is None
Two weak ones are :: why_stop([5, 1, 0], 1, 10) == "nothing new"
Money comes first :: why_stop([5, 0, 0], 10, 10) == "budget"
Rounds :: why_stop([3] * 10, 1, 10) == "rounds"
The start is not the end :: why_stop([], 0, 10) is None and why_stop([1], 0, 10) is None
=== hint
`len(new_facts) >= 2 and sum(new_facts[-2:]) < 2`
=== solution
def why_stop(new_facts: list[int], spent: float, budget: float, most: int = 10) -> str | None:
    if spent >= budget:
        return "budget"
    if len(new_facts) >= most:
        return "rounds"
    if len(new_facts) >= 2 and sum(new_facts[-2:]) < 2:
        return "nothing new"
    return None
```

```work Sade, product
"Competitor X uses twelve agents. We use one. Are we behind?"
- "Yes, let's add more agents." >> More agents, more tokens, more places to misunderstand each other.
+ "Depends on the task. Ours is mostly one long line of steps, so extra agents would just wait. Let me measure one versus three on ten real reports." >> The number of agents is not a feature. Time, cost and quality are.
- "Twelve agents is just marketing." >> Sometimes. For wide reading, a team really is faster.
```
