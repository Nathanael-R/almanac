---
title: Ask several times and vote
stage: The parts that do the work
file: vote.py
gives: A steadier answer, and a sign of doubt
prod: The share of votes is worth more than the winner. Under a line you choose, send the case to a person or a stronger model. That makes voting a cheap doubt detector.
deep: sampling#Several samples instead of one | llm-judges
---
Ask the same question five times, and wrong answers scatter while right ones agree. Taking the most frequent one is [[self-consistency]]. It costs five times as much, unless you stop once the result is clear.

```predict
Q: Five tries give 7, 7, 12, 7, 2. What do you know?
- The answer is 7 for certain >> Three of five agree. If the model misreads the question, all five can agree on nonsense.
+ 7 is likely, and the model was not sure >> You use both: the winner, and how close it was.
- The model is broken >> Different answers to the same question are normal for a system that draws lots.
```

```build
=== task
Call `ask(0)`, `ask(1)`, … up to `n` times. An answer of `None` is no vote, but it was a call. Stop as soon as one answer has `enough` votes. Return `{"answer", "share", "calls"}`, where `share` is the winner's votes divided by the **calls**. Without any vote: `None` and 0.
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
