---
title: Stopping rules: when is it enough?
stage: The parts that do the work
file: stopping.py
gives: Research that ends, for a good reason
prod: Tell people why the research stopped. If the budget ran out, they might want to spend more. If two rounds found nothing new, they can be fairly sure the topic is covered.
deep: agent-loop#Limits every loop needs | agent-loop#Autonomy is a dial
---
A coding agent is finished when the tests pass. Research is never finished. There is always one more article. People notice at some point that they only read what they know already. An agent goes on reading all night, if you let it.

So your code decides, with three rules.

## 1. The money is used up

This one comes first, because it always applies, even if something new is being found.

## 2. There were enough rounds

A simple upper limit, in case the other rules do not work.

## 3. Nothing new comes in

This is the interesting one. Count how many **new** facts each round has brought. One empty round is not yet a sign, as it may just have been a bad search. Two weak rounds one after the other are:

```python
for new_facts in [[5, 3], [5, 0], [5, 0, 4], [5, 1, 0]]:
    last_two = new_facts[-2:]
    print(new_facts, "| last two:", sum(last_two), "| stop:", len(new_facts) >= 2 and sum(last_two) < 2)
```

```output
[5, 3] | last two: 8 | stop: False
[5, 0] | last two: 5 | stop: False
[5, 0, 4] | last two: 4 | stop: False
[5, 1, 0] | last two: 1 | stop: True
```

In the third case it was worth going on after the empty round. If the program had stopped after the first zero, it would have missed four facts.

This is called **diminishing returns**: each further round costs as much as the last, but brings less and less.

## Say why it stopped

The function returns the reason, and not just "stop". For the reader, it makes a big difference:

- `"nothing new"`: the subject is probably covered.
- `"budget"`: there might be more, if somebody pays for it.

```predict
Q: The budget is used up, and at the same time the last two rounds have brought nothing. Which reason do you give?
- "nothing new", because it sounds better >> It would even be true. But somebody who reads it learns nothing about the limit.
+ "budget", because the hardest limit comes first >> A fixed order makes the result predictable. Money is the one rule that must never be broken.
- Both >> The function returns one. If you want more, you could store the numbers as well.
```

```build
=== task
`why_stop(new_facts, spent, budget, most)` returns a reason or `None`. Check in this order:

1. `"budget"`, if `spent` has reached the budget.
2. `"rounds"`, if there were `most` rounds.
3. `"nothing new"`, if there were at least two rounds, and the last two **together** brought fewer than 2 new facts.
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

## What you have now

Research that ends, for a reason you can name. You have all the parts for a team: a plan, briefs, checks, and an end.

In the second stage they get to work. You begin with a single researcher.

```work Sade, product
"Competitor X uses twelve agents. We use one. Are we behind?"
- "Yes, let's add more agents." >> More agents, more tokens, more places to misunderstand each other.
+ "Depends on the task. Ours is mostly one long line of steps, so extra agents would just wait. Let me measure one versus three on ten real reports." >> The number of agents is not a feature. Time, cost and quality are.
- "Twelve agents is just marketing." >> Sometimes. For wide reading, a team really is faster.
```
