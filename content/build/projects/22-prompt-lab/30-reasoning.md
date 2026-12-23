---
title: Let it think, then read the answer
stage: The parts that do the work
file: reasoning.py
gives: The answer, kept apart from the thinking
prod: Newer models think by themselves before they answer, and you set how much with a setting such as effort. Then "think step by step" adds little. The rule stays the same: never show the thinking as the answer, and never parse a number out of the middle of it.
deep: prompting#Asking for reasoning | how-models-are-made
---
[[chain-of-thought]] means letting the model write the steps before the answer. A model produces one token after another, so an answer in the first token leaves no room for work. With the steps on paper, every step can use the one before.

Now the reply contains six numbers. Which one is the answer? Agree on a marker.

```build
=== task
Find the **last** line that starts with `Answer:` and return `{"answer", "thinking"}`. `answer` is a number: `1,200` is 1200, and `7 pens` is 7. `thinking` is everything before that line. Without the marker, or without a number after it, `answer` is `None`: do not guess.
=== starter
import re

def read_answer(reply: str) -> dict:
    lines = reply.split("\n")
    for i in range(len(lines)):
        if lines[i].startswith("Answer:"):
            found = re.search(r"-?\d+(\.\d+)?", lines[i])
            if found:
                return {"answer": float(found[0]), "thinking": "\n".join(lines[:i])}
            break
    return {"answer": float(re.findall(r"\d+", reply)[-1]) if re.findall(r"\d+", reply) else None, "thinking": reply}
=== lines
for i in range(len(lines)): :: A model that corrects itself writes "Answer: 9. Wait…" and then the real one. The last counts.
found = re.search(r"-?\d+(\.\d+)?", lines[i]) :: "1,200" is read as 1. An answer that is wrong by a factor of a thousand, and nobody sees an error.
return {"answer": float(re.findall(r"\d+", reply)[-1]) if re.findall(r"\d+", reply) else None, "thinking": reply} :: Takes any number it can find. Often right, sometimes a page number. A clear "no answer" can be repeated, a wrong number cannot be noticed.
=== check
Reads the answer :: read_answer("3 x 4 = 12\n12 - 5 = 7\nAnswer: 7") == {"answer": 7, "thinking": "3 x 4 = 12\n12 - 5 = 7"}
The last one counts :: read_answer("Answer: 9\nWait, no.\nAnswer: 7")["answer"] == 7
Understands 1,200 and units :: [read_answer("Answer: 1,200")["answer"], read_answer("Answer: 7 pens")["answer"], read_answer("Answer: -2.5")["answer"]] == [1200, 7, -2.5]
Does not guess :: read_answer("I think it is 7, but it depends.")["answer"] is None
No number after the marker :: read_answer("Answer: unclear")["answer"] is None
=== helpers

=== hint
Go through the lines from the end. `re.search(r"-?\d+(\.\d+)?", …)` finds a number, after the commas are gone.
=== solution
import re

def read_answer(reply: str) -> dict:
    lines = reply.split("\n")
    for i in reversed(range(len(lines))):
        if lines[i].startswith("Answer:"):
            found = re.search(r"-?\d+(\.\d+)?", lines[i].replace(",", ""))
            if found:
                return {"answer": float(found[0]), "thinking": "\n".join(lines[:i])}
            break
    return {"answer": None, "thinking": reply}
```

```play Thinking costs tokens. What does it buy?
look :: Count over 60 tries. Then ask yourself whether you would pay for it with a yes-or-no question.
pick way = plain:Answer at once, think:Step by step :: Ask for
===
from pupil import PROBLEMS, ask, tokens
from reasoning import read_answer
import view
tail = ('\nWork step by step.' if way == "think" else "") + '\nEnd with "Answer: <number>".'
right = cost = n = 0
for q, _, a in PROBLEMS:
    for s in range(10):
        r = ask(q + tail, s); n += 1; right += read_answer(r)["answer"] == a; cost += tokens(q + tail) + tokens(r)
view.bars([("Right", right / n, f"{right / n:.0%}", "good" if right / n > .7 else "bad")])
view.figures([("Tokens for one answer", round(cost / n))]); view.message("One reply", ask(PROBLEMS[0][0] + tail))
```
