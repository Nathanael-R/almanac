---
title: ReAct: think, act, observe
stage: The parts that do the work
file: react.py
gives: A model that uses tools through plain text
prod: Most APIs now have [[tool-calling]] built in, so use that when you can. ReAct is still worth knowing, because some open models need it and most agent logs you read will follow the same pattern.
deep: agent-loop#Build the loop once | tool-use#The model asks, your code acts
---
"How many people live in the capital of Kenya?" To answer that, you must first look up the capital, and then its population. The second question depends on the first answer, so nobody can write a fixed chain in advance.

With [[react]], short for *reason and act*, the model decides step by step. It writes a thought and one action. **Your code** carries out the action and writes down what came of it, the observation. Then the model continues:

| Who writes | Text |
|---|---|
| the model | Thought: First I need the capital. |
| the model | Action: lookup[capital of Kenya] |
| **your code** | Observation: Nairobi |
| the model | Thought: Now the number of people. … |

## The model invents observations

A model has read thousands of texts like this one. So after its action, it happily continues and writes the observation itself:

```python
from pupil import thinker

print(thinker("Question: How many people live in the capital of Kenya?"))
```

```output
Thought: First I need the capital.
Action: lookup[capital of Kenya]
Observation: Mombasa
Final: Mombasa
```

It never looked anything up. "Mombasa" is invented, and it is wrong. Everything from the first `Observation:` on must be thrown away. `split` does it:

```python
reply = "Action: lookup[x]\nObservation: 9\nFinal: 9"
print(repr(reply.split("Observation:")[0].rstrip()))
```

```output
'Action: lookup[x]'
```

## Read the action

```python
import re

found = re.search(r"Action: (\w+)\[(.*?)\]", "Thought: hm\nAction: lookup[capital of Kenya]")
print(found[1], "|", found[2])
```

```output
lookup | capital of Kenya
```

The round brackets in the pattern mark the parts you want: `found[1]` is the name of the tool, and `found[2]` its input. `\[` means a real square bracket.

## Errors are observations too

If a page does not exist, do not let the program crash. Write the error as the observation. The model reads it and can try another word.

```predict
Q: Your parser finds both an `Action:` and a `Final:` in one reply, before any cut. What has probably happened?
- The model was very fast and is finished >> It cannot know the result of an action that nobody has carried out.
+ It invented the observation and drew a conclusion from it >> Cut at `Observation:` first. The action remains, and your code does the real work.
- The tool returned two results >> No tool has run yet.
```

```build
=== task
`parse_move` reads one reply, and `run_react` is the loop around it. Two lines are wrong:

1. In `parse_move`, cut the reply at `Observation:` before you search it.
2. In `run_react`, turn an error of a tool into the text `Error: …` in `seen`, so that the model can react to it.
=== starter
import re

def parse_move(reply: str) -> tuple[str, str, str]:
    cut = reply
    act = re.search(r"Action: (\w+)\[(.*?)\]", cut)
    if act:
        return "act", act[1], act[2]
    final = re.search(r"Final: (.+)", cut)
    return ("final", final[1].strip(), "") if final else ("unclear", "", "")

def run_react(question: str, model, tools: dict, limit: int = 6) -> tuple:
    text = f"Question: {question}"
    for _ in range(limit):
        reply = model(text)
        kind, name, given = parse_move(reply)
        text += "\n" + reply.split("Observation:")[0].rstrip()
        if kind == "final":
            return name, text
        try:
            seen = tools[name](given) if kind == "act" else "Write one line with Action: tool[input] or Final: answer."
        except Exception as e:
            raise
        text += f"\nObservation: {seen}"
    return None, text
=== lines
cut = reply :: The invented observation stays, and with it the invented answer. Ask for the capital of Kenya and you get Mombasa.
raise :: One missing page ends everything. The model could have tried another word.
=== check
Reads an action :: parse_move("Thought: hm\nAction: lookup[capital of Kenya]")[:3] == ("act", "lookup", "capital of Kenya")
Reads the end :: parse_move("Final: Nairobi") == ("final", "Nairobi", "")
Ignores invented results :: parse_move("Action: lookup[x]\nObservation: 9\nFinal: 9") == ("act", "lookup", "x")
Finds the real answer :: run_react("Q", thinker, {"lookup": lookup})[0] == "Nairobi, with about 4.4 million people"
Nothing invented in the text :: "Mombasa" not in run_react("Q", thinker, {"lookup": lookup})[1]
Errors go back to the model :: "Error" in run_react("Q", lambda p: "Final: gave up" if "Error" in p else "Action: lookup[nowhere]", {"lookup": lookup})[1]
Gives up in the end :: run_react("Q", lambda p: "Hmm", {}, 3)[0] is None
=== helpers
from pupil import lookup, thinker
=== hint
`re.search(r"Action: (\w+)\[(.*?)\]", cut)` finds the tool and its input.
=== solution
import re

def parse_move(reply: str) -> tuple[str, str, str]:
    cut = reply.split("Observation:")[0].rstrip()
    act = re.search(r"Action: (\w+)\[(.*?)\]", cut)
    if act:
        return "act", act[1], act[2]
    final = re.search(r"Final: (.+)", cut)
    return ("final", final[1].strip(), "") if final else ("unclear", "", "")

def run_react(question: str, model, tools: dict, limit: int = 6) -> tuple:
    text = f"Question: {question}"
    for _ in range(limit):
        reply = model(text)
        kind, name, given = parse_move(reply)
        text += "\n" + reply.split("Observation:")[0].rstrip()
        if kind == "final":
            return name, text
        try:
            seen = tools[name](given) if kind == "act" else "Write one line with Action: tool[input] or Final: answer."
        except Exception as e:
            seen = f"Error: {e}"
        text += f"\nObservation: {seen}"
    return None, text
```

## What you have now

A small [[agent]]: a model that chooses its next step and works with real results. Today most providers offer [[tool-calling]], which does the same with proper data instead of text. The pattern of thinking, acting and observing is the same, and you will build on it in **Coding agent**.

That completes the techniques. The remaining lessons are about working with prompts in a team.

```play Who wrote the observation?
look :: "What the model wrote" contains results that no tool ever returned.
===
import view
from pupil import lookup, thinker
from react import run_react
view.message("What the model wrote at its first turn", thinker("Question"), "bad")
answer, text = run_react("How many people live in the capital of Kenya?", thinker, {"lookup": lookup})
view.message("What really happened", text, "good")
```
