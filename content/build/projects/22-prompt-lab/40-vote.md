---
title: Self-consistency: ask several times and vote
stage: The parts that do the work
file: vote.py
gives: A steadier answer, and a sign of doubt
prod: How many votes the winner got can tell you more than the answer itself. If the samples don't agree, send that case to a person or a stronger model.
deep: sampling#Several samples instead of one | llm-judges
---
A model draws lots when it chooses its words. So the same question can lead to different answers:

```python
from pupil import PROBLEMS, ask
from reasoning import read_answer

prompt = PROBLEMS[2][0] + '\nWork step by step. End with "Answer: <number>".'
print([read_answer(ask(prompt, seed))["answer"] for seed in range(12)])
print("right:", PROBLEMS[2][2])
```

```output
[45.0, 50.0, 45.0, 45.0, 40.0, 45.0, 45.0, 45.0, 45.0, 45.0, 45.0, 45.0]
right: 45
```

There are many ways to make a mistake and only one to be right. So wrong answers tend to **scatter**, and the right one keeps coming back. If you take the most frequent answer, you are right more often than with a single try. This is called [[self-consistency]].

## It costs five times as much

Five calls cost five times the price of one. So stop as soon as the result is clear. If the first three of five agree, the last two cannot change anything.

## How many agree is information too

"5 of 5" and "2 of 5" may give the same winner, but you should trust them differently. A close vote is a good reason to ask a person or a stronger model.

Be honest when you calculate the share. A reply without a readable answer is not a vote, but it was a call:

```python
from collections import Counter

votes = Counter([4])
calls = 5
winner, count = votes.most_common(1)[0]
print(winner, count / sum(votes.values()), count / calls)
```

```output
4 1.0 0.2
```

Only one of five calls gave an answer. Divided by the votes, that looks like 100% agreement. Divided by the calls, it is 20%, and that is the truth.

```predict
Q: Five tries give 7, 7, 12, 7, 2. What do you know?
- The answer is certainly 7 >> Three of five agree. If the model misreads the question, all five can agree on nonsense.
+ 7 is likely, and the model was not quite sure >> You use both: the winner, and how close it was.
- The model is broken >> Different answers to the same question are normal for a system that draws lots.
```

```build
=== task
`vote(ask, n, enough)` calls `ask(0)`, `ask(1)` and so on, up to `n` times. Three things need work:

1. An answer of `None` is not a vote. Skip it, but it still counts as a call.
2. Stop as soon as one answer has `enough` votes.
3. Calculate `share` as the winner's votes divided by the **calls**.
=== starter
from collections import Counter

def vote(ask, n: int = 5, enough: int = 3) -> dict:
    votes, calls = Counter(), 0
    for i in range(n):
        answer = ask(i)
        calls += 1
        if False:
            continue
        votes[answer] += 1
    if not votes:
        return {"answer": None, "share": 0, "calls": calls}
    winner, count = votes.most_common(1)[0]
    return {"answer": winner, "share": count / sum(votes.values()), "calls": calls}
=== lines
votes[answer] += 1 :: Runs to the end even when the first three agree. You pay for two calls that cannot change anything.
if False: :: "No answer" collects votes and can win the election.
/ sum(votes.values()) :: One usable answer in five tries looks like 100% agreement. It is a model that failed four times.
=== check
The majority wins :: vote([7, 7, 12, 7, 2].__getitem__, 5, 5)["answer"] == 7
Stops when it is clear :: vote([7, 7, 7, 1, 1].__getitem__, 5, 3) == {"answer": 7, "share": 1.0, "calls": 3}
Silence is not a vote :: vote([None, None, 4, None, None].__getitem__, 5, 3) == {"answer": 4, "share": 0.2, "calls": 5}
Nobody answered :: vote([None, None].__getitem__, 2, 2) == {"answer": None, "share": 0, "calls": 2}
=== helpers

=== hint
`collections.Counter` counts the votes, and `votes.most_common(1)[0]` gives the winner with its number.
=== solution
from collections import Counter

def vote(ask, n: int = 5, enough: int = 3) -> dict:
    votes, calls = Counter(), 0
    for i in range(n):
        answer = ask(i)
        calls += 1
        if answer is None:
            continue
        votes[answer] += 1
        if votes[answer] >= enough:
            break
    if not votes:
        return {"answer": None, "share": 0, "calls": calls}
    winner, count = votes.most_common(1)[0]
    return {"answer": winner, "share": count / calls, "calls": calls}
```

## What you have now

A steadier answer and a warning sign for doubtful cases. Use it for questions where a mistake is expensive, not for every request. And note its limit: voting only helps if the model is right more often than it makes any **particular** mistake.

Up to now each question was a single task. Many real jobs contain several.

```play When does voting help?
look :: Try it with the weak prompt first. A crowd that is wrong more often than right does not become wise.
pick prompt = think:A good prompt, plain:A weak prompt :: Vote over
range n = 1 15 2 1 :: Most calls allowed
===
from pupil import PROBLEMS, ask
from reasoning import read_answer
from vote import vote
import view
tail = ('\nWork step by step.' if prompt == "think" else "") + '\nEnd with "Answer: <number>".'
right = calls = 0
for q, _, a in PROBLEMS:
    for t in range(5):
        r = vote(lambda s: read_answer(ask(q + tail, t * 100 + s))["answer"], int(n), int(n) // 2 + 1); right += r["answer"] == a; calls += r["calls"]
view.bars([("Right", right / 30, f"{right / 30:.0%}", "good" if right >= 27 else "")]); view.figures([("Calls for one answer", f"{calls / 30:.1f}")])
```
