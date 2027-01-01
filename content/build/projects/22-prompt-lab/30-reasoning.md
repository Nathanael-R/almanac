---
title: Chain of thought: let the model think first
stage: The parts that do the work
file: reasoning.py
gives: The answer, kept apart from the thinking
prod: Newer models think before they answer anyway, and you control how much with a setting such as effort. Adding "think step by step" doesn't do much for them. You still shouldn't show that thinking as the answer, or pull a number out of the middle of it.
deep: prompting#Asking for reasoning | how-models-are-made
---
Ask somebody a sum with three steps and demand the result immediately. They will guess. A language model has the same problem: it writes one token after another, and if the first one has to be the answer, there was no room to calculate.

So let it write the steps first. This is called [[chain-of-thought]]:

```python
from pupil import PROBLEMS, ask

question = PROBLEMS[0][0]
print(question)
print("-----")
print(ask(question))
print("-----")
print(ask(question + '\nWork step by step. End with "Answer: <number>".'))
```

```output
Ada buys 3 packs of 4 pens and gives away 5. How many pens are left?
-----
I think it is 7, but it depends.
-----
3 x 4 = 12
12 - 5 = 7
Answer: 7
```

Many newer models think before they answer without being asked. The rest of this lesson applies to them as well.

## Which number is the answer?

The second reply contains many numbers. Your program needs exactly one of them. So you agree on a marker, `Answer:`, and read what follows it. Three details matter.

**The last marker counts.** Models correct themselves: "Answer: 9. No, wait." To search from the end, go through the positions in reverse:

```python
lines = ["Answer: 9", "No, wait.", "Answer: 7"]
for i in reversed(range(len(lines))):
    if lines[i].startswith("Answer:"):
        print(i, lines[i])
        break
```

```output
2 Answer: 7
```

**Numbers can be written in several ways.** `1,200` contains a comma, and without care you read only the 1:

```python
import re

pattern = r"-?\d+(\.\d+)?"
line = "Answer: 1,200 euros"
print(re.search(pattern, line)[0])
print(re.search(pattern, line.replace(",", ""))[0])
```

```output
1
1200
```

The pattern means: perhaps a minus, then digits, and then perhaps a point with more digits.

**If there is no answer, say so.** Return `None`. A missing answer can be asked for again. A wrong number that looks right is noticed by nobody.

```predict
Q: The reply is "On page 12 it says 30, so it may be 30 or 40." There is no marker. What should your function return?
- 40, the last number >> It is only a guess of yours, not an answer of the model.
- 30, it occurs most often >> Counting is guessing as well.
+ `None` >> The model did not give an answer in the agreed form. The caller can ask again, which is better than passing on a guess.
```

```build
=== task
`read_answer(reply)` returns a dictionary with `answer` and `thinking` (everything before the answer line). Three lines are wrong:

1. Search for the **last** line that begins with `Answer:`.
2. Remove the commas before you search for the number.
3. If there is no answer, return `None` for `answer` and the whole reply as `thinking`. Do not pick any number you can find.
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

## What you have now

The model gets room to work, and your program still finds the one number it needs. Show users the answer, not the thinking.

Thinking makes answers better, but not certain. Ask the same question twice, and you may get two results. That sounds like a weakness, and the next lesson makes use of it.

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
