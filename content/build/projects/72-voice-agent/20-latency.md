---
title: Where does the second go?
stage: The parts that do the work
file: latency.py
gives: An answer in under a second, and a list of what to cut
prod: Write your [[latency-budget]] down where the whole team can see it. When someone suggests "just a quick safety check, 300 ms", you can all see where that time would have to come from.
deep: cost-and-latency#Where the seconds go | inference#Two phases
---
Between "caller stops" and "agent starts" lie four stages: waiting for silence, speech to text, the model, text to speech. If each waits until the one before is **completely** done, it takes seconds. If each passes on its first piece at once, only the *first pieces* add up. That is [[streaming]] through a pipeline.

```build
=== task
`first_sound` adds up the time to the first piece of each stage. `whole_answer` is the time without streaming: each stage has `(first, rest)` and must finish completely. `biggest_saving` names the stage to work on: the one furthest above its `target`, or `None`.
=== starter
def first_sound(stages: dict[str, float]) -> float:
    return max(stages.values())

def whole_answer(stages: dict[str, tuple[float, float]]) -> float:
    return sum(first for first, rest in stages.values())

def biggest_saving(stages: dict[str, float], targets: dict[str, float]) -> str | None:
    return max(stages, key=stages.get)
=== lines
return max(stages.values()) :: They run one after another, not side by side. The first word cannot be spoken before it is thought.
max(stages, key=stages.get) :: The longest stage is not always the one to fix. 500 ms for a model may be the best there is, while 600 ms of silence could easily be 300.
=== check
First pieces add up :: first_sound({"a": 300, "b": 200, "c": 500}) == 1000
Without streaming, everything :: whole_answer({"a": (300, 0), "b": (200, 400), "c": (500, 2500)}) == 3900
Furthest above its target :: biggest_saving({"silence": 600, "model": 700}, {"silence": 300, "model": 600}) == "silence"
All fine :: biggest_saving({"a": 100}, {"a": 200}) is None
=== hint
`over = {s: ms - targets.get(s, ms) for s, ms in stages.items()}`, then the largest, if it is above 0.
=== solution
def first_sound(stages: dict[str, float]) -> float:
    return sum(stages.values())

def whole_answer(stages: dict[str, tuple[float, float]]) -> float:
    return sum(first + rest for first, rest in stages.values())

def biggest_saving(stages: dict[str, float], targets: dict[str, float]) -> str | None:
    over = {s: ms - targets.get(s, ms) for s, ms in stages.items()}
    worst = max(over, key=over.get, default=None)
    return worst if worst is not None and over[worst] > 0 else None
```

```play Your budget
look :: Which part is the longest? Speeding up any other one hardly helps.
pick setup = usual:A usual setup, big:A large model, hasty:Answers too early, tuned:Well tuned :: The system
===
silence, hear, model, speak = {"usual": (600, 300, 700, 200), "big": (600, 300, 2200, 200), "hasty": (150, 300, 700, 200), "tuned": (400, 150, 350, 100)}[setup]
from latency import first_sound, whole_answer, biggest_saving
import view
s = {"silence": silence, "speech to text": hear, "model": model, "text to speech": speak}
t = 0; lanes = []
for k, ms in s.items(): lanes.append((k, t, t + ms, f"{ms} ms")); t += ms
view.lanes(lanes, title="Milliseconds")
rest = {"silence": 0, "speech to text": 200, "model": 2500, "text to speech": 2000}
view.figures([("With streaming", f"{first_sound(s) / 1000:.2f} s", "good" if first_sound(s) <= 1000 else "bad"), ("Without", f"{whole_answer({k: (v, rest[k]) for k, v in s.items()}) / 1000:.1f} s", "bad")])
b = biggest_saving(s, {"silence": 400, "speech to text": 200, "model": 400, "text to speech": 150}); view.say(f"Work on this first: {b}." if b else "Within every target.")
```
