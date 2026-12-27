---
title: Tell a colleague what to do
stage: The parts that do the work
file: briefing.py
gives: Workers that do their part, and nothing twice
prod: Every spawned worker starts completely blind and sees **only** the brief you hand it. In production multi-agent systems, most wasted spend and duplicate work trace straight back to vague briefs that leave workers guessing at scope and overlap.
deep: orchestration#A brief that works | context-engineering
---
When you spin up a worker agent, it wakes up with a completely blank slate: it cannot see the user's original question, nor can it peek at what its teammates are researching. Hand it a one-line prompt like `"Research size."` and it will wander off without knowing *which* market, what decision is at stake, or whether another worker is already pulling competitor names.

A clear brief fixes all of that before the first search even runs. It names the overarching goal (`"Is this market worth entering?"`), states this worker's exact slice, draws crisp boundaries (`"Do not cover players or rules"`), passes along any finished results worth building on, caps the search budget, and asks for one claim per line with its source URL.

```build
=== task
Build the text from `goal`, `task`, `others`, `results` (finished tasks it may use) and `calls` (allowed searches). It must contain: the goal, the task, what others are doing with "do not", results if there are any, the limit, and the wanted form: one claim per line with its URL.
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
