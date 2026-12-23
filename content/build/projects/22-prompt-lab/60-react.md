---
title: Think, act, look
stage: The parts that do the work
file: react.py
gives: A model that uses tools through plain text
prod: Today's APIs have [[tool-calling]] built in, and you should use it. ReAct is still worth knowing: open models without tool calling need it, and every agent trace you will ever read has this shape.
deep: agent-loop#Build the loop once | tool-use#The model asks, your code acts
---
[[react]] stands for *reason and act*. The model writes a thought and one action. **Your code** carries it out and writes the observation. Then the model goes on.

There is one trap. A model has read thousands of such texts, so after its action it happily writes the observation itself. It invents it. Whatever comes after the action must be cut off.

```build
=== task
`parse_move` reads one reply. **Cut it at `Observation:`** first. `Action: tool[input]` gives `("act", tool, input)`. `Final: text` gives `("final", text, "")`. Anything else gives `("unclear", "", "")`. If both appear, the action counts. `run_react` adds the cut reply and `Observation: …` to the prompt and asks again, up to `limit` times. Tool errors and unclear replies become observations too. It returns `(answer or None, the whole text)`.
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
cut = reply :: The model's invented observation stays, and with it the invented answer. Ask for the capital of Kenya and you get Mombasa.
raise :: One page that does not exist ends everything. The model could have tried another word.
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
