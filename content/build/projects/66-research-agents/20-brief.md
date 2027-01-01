---
title: The brief: tell a colleague what to do
stage: The parts that do the work
file: briefing.py
gives: Workers that do their part, and nothing twice
prod: A worker knows **only** what you put in the brief. If the brief is vague, workers guess, and two of them end up doing the same job. A lot of the wasted money in multi-agent systems comes from that.
deep: orchestration#A brief that works | context-engineering
---
Imagine that you come to a new company in the morning, and there is a note on your desk: "Research size." The size of what? What for? By when? Is somebody else working on it already?

This is how a worker agent feels. It does not know the original question, or what the others are doing. It knows **only** what is in its prompt. But unlike you, it will not ask. It guesses, and begins.

## What belongs in it

1. **The goal**: what does the person want to know in the end? Then the worker can judge what is important.
2. **Its part**, precisely.
3. **The borders**: what are others working on, so that it should leave it alone?
4. **What is known already**, if it builds on that.
5. **A limit**: how many searches are allowed? And what if it finds nothing?
6. **The form** of the answer, so that your code can process it.

Compare the note above with a real brief:

```python
from briefing import brief

print(brief("Is this market worth entering?", "size", ["players", "rules"], {}, 5))
```

```output
The person wants to know: Is this market worth entering?
Your part: size
Colleagues are working on players, rules. Do not cover those.
Use at most 5 searches. If you find nothing reliable, say so.
Answer with one claim per line, each followed by the URL of the page you read it on.
```

The fourth line is easily forgotten. Without "If you find nothing reliable, say so", a worker that finds nothing invents something, because it believes that an answer is expected.

## Only what exists

If nobody else is working, the line about colleagues should not be there. The same goes for earlier results. An empty heading is confusing. So collect lines in a list, and add some of them only if there is something to say:

```python
lines = ["Your part: size"]
results = {}
if results:
    lines += ["Earlier results you can use:"]
lines += ["Use at most 5 searches."]
print("\n".join(lines))
```

```output
Your part: size
Use at most 5 searches.
```

```predict
Q: Two workers have the tasks "market size" and "market overview", without borders. What do you get?
- Two independent views, which is good for quality >> That could be a plan. Here it is an accident.
+ Twice the same thing for twice the price, and something else is missing >> An overview begins with the size. Vague borders are the most common reason for wasted money in such teams.
- An error >> Nobody notices anything. Both deliver.
```

```build
=== task
Build the text in `brief(goal, task, others, results, calls)`. It must contain:

1. the goal, and this worker's part
2. what the others are working on, with "Do not cover", but only if there are others
3. earlier results, but only if there are some
4. the limit, such as "at most 5 searches", and what to do if nothing is found
5. the form: one claim per line, with the URL of the page
=== starter
def brief(goal: str, task: str, others: list[str], results: dict[str, str], calls: int = 8) -> str:
    return f"Research {task}."
=== lines
return f"Research {task}." :: Size of what? Why? For whom? How long? Read your brief as if you had just arrived from another company. If you would have a question, the agent has it too, but it will not ask. It guesses.
=== check
Knows the goal :: "Is this market worth entering?" in _b()
Knows the borders :: "players" in _b() and "do not" in _b().lower()
Gets earlier results :: "4 billion" in _b()
No empty heading :: "earlier" not in brief("g", "t", [], {}).lower() and "do not" not in brief("g", "t", [], {}).lower()
Knows when to stop :: "5 searches" in _b()
Knows the form :: "url" in _b().lower()
=== helpers
def _b(): return brief("Is this market worth entering?", "size", ["players", "rules"], {"history": "It was 4 billion"}, 5)
=== hint
Collect lines in a list, adding the ones about others and earlier results only `if others:` and `if results:`.
=== solution
def brief(goal: str, task: str, others: list[str], results: dict[str, str], calls: int = 8) -> str:
    lines = [f"The person wants to know: {goal}", f"Your part: {task}"]
    if others:
        lines.append(f"Colleagues are working on {', '.join(others)}. Do not cover those.")
    if results:
        lines += ["Earlier results you can use:"] + [f"- {k}: {v}" for k, v in results.items()]
    lines += [f"Use at most {calls} searches. If you find nothing reliable, say so.",
              "Answer with one claim per line, each followed by the URL of the page you read it on."]
    return "\n".join(lines)
```

## What you have now

Tasks that a stranger could carry out. This is a good test, not only for agents: give your brief to somebody who knows nothing about it. If they have a question, the answer is missing.

In the experiment, you can calculate whether it is worth dividing the work at all. The workers go out, and come back with claims. Can you believe them?

```play Does splitting pay?
look :: Splitting saves time, and it costs. When is it worth it?
pick case = market:A market report, fact:One quick fact, big:Ten companies compared :: The task
===
parts, reading = {"market": (4, 40), "fact": (1, 5), "big": (10, 60)}[case]
import view
overhead = 6
one = sum(min(200, (i + 1) * reading) for i in range(parts)); many = parts * (reading + overhead) + overhead
view.bars([("One agent, minutes", parts * 3, f"{parts * 3}"), ("A team, minutes", 3 + 2, "5", "good")], top=max(parts * 3, 5))
view.bars([("One agent, tokens", one, f"{one}k"), ("A team, tokens", many, f"{many}k")], top=max(one, many))
view.say("One agent carries everything it has read along, part after part. Workers start fresh. With small parts the briefing costs more than it saves.")
```
